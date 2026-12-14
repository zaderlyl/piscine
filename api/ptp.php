<?php
declare(strict_types=1);

// Les échanges PTP. La page des exos appelle ce script régulièrement : chaque appel signale la
// présence de l'élève, fait avancer les délais, puis applique l'action demandée.
// Requête : POST avec un corps JSON { utilisateur, action, ... }
//   « utilisateur » : le compte de la page. Actions :
//     signal                              rien d'autre que la présence
//     valider   { exo, copie }            les tests de l'exo passent (copie : { fichier: contenu })
//     confirmer                           le correcteur tiré répond
//     code      { code }                  l'élève corrigé saisit le code du correcteur
//     avis      { verdict }               l'élève corrigé : bon ou erreur (« Pas bon »), après le code
//     annuler | relancer                  l'élève annule ou relance sa recherche
//     entrainement { exo }                les tests d'un exo « non validé » passent en entraînement
//     note      { utile: bool }           l'élève corrigé dit si l'explication l'a aidé (échange fini depuis
//                                         moins de 15 min, une seule fois ; « a_noter » dit s'il y en a un)
// Réponses : 200 { ok, raison, utilisateur, actif, maintenant, moi, echange, valides, non_valides, entraines }
//            (heures en millisecondes, données par le serveur ; ok faux : action refusée),
//            400 demande mal formée, 401 personne n'est connecté,
//            403 l'élève n'est pas entré dans la session ouverte, 405 mauvaise méthode,
//            409 la page est à un autre compte, 500 erreur du serveur.
// Le code à 6 chiffres n'est envoyé qu'au correcteur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/ptp-stockage.php';
require_once __DIR__ . '/seances.php';

const PTP_FORMAT_EXO = '#^[a-z0-9_-]+(/[a-z0-9_-]+)+$#iD';
const PTP_COPIE_MAX = 200000;        // octets
const PTP_ACTIONS = ['signal', 'valider', 'confirmer', 'code', 'avis', 'annuler', 'relancer', 'entrainement', 'note'];
const PTP_DELAI_NOTE = 900000;           // ms après la fin de l'échange

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

// null si l'exo n'existe pas ; faux pour un exo marqué « ptp: non ».
function ptpExoEligible(string $exo): ?bool
{
    $chemin = __DIR__ . '/../exos/' . $exo . '.md';
    if (!is_file($chemin)) {
        return null;
    }
    $entete = preg_match('/\A---\R(.*?)\R---/s', (string) file_get_contents($chemin), $m) ? $m[1] : '';
    return preg_match('/^ptp:[ \t]*non[ \t]*\r?$/m', $entete) !== 1;
}

// L'échange que $moi peut encore noter : fini comme élève corrigé, récent, pas déjà noté. null sinon,
// et aussi sur une base sans la colonne « utile » (migration 009 pas passée) : le PTP continue.
function ptpEchangeANoter(PDO $pdo, int $moi, int $now): ?int
{
    try {
        $requete = $pdo->prepare(
            "SELECT id, utile FROM ptp_echanges WHERE eleve_id = ? AND etat = 'termine' AND termine_le >= ?
             ORDER BY termine_le DESC, id DESC LIMIT 1"
        );
        $requete->execute([$moi, $now - PTP_DELAI_NOTE]);
        $ligne = $requete->fetch();
    } catch (PDOException $e) {
        return null;
    }
    return $ligne && $ligne['utile'] === null ? (int) $ligne['id'] : null;
}

// Ce que $moi a le droit de savoir.
function ptpVue(PDO $pdo, array $s, int $moi, int $now): array
{
    $e = $s['eleves'][$moi];
    $vue = [
        'moi' => [
            'etat' => $e['etat'],
            'bloque' => $e['exoEnAttente'] ? $e['exoPtp'] : null,    // l'exo qui attend son échange
            'message' => $e['message'],
        ],
        'echange' => null,
    ];
    $identite = $pdo->prepare('SELECT prenom, nom FROM users WHERE id = ?');

    $echId = $e['echangeId'];
    if ($echId !== null && isset($s['echanges'][$echId])) {
        $ech = $s['echanges'][$echId];
        $corrige = $ech['eleve'] === $moi;
        $rencontre = in_array($ech['etat'], ['confirme', 'en_cours'], true);
        $detail = [
            'role' => $corrige ? 'eleve' : 'correcteur',
            'etat' => $ech['etat'],
            'echeance' => $ech['deadline'],
            'partenaire' => null,
        ];
        // Les noms et l'exo ne sont donnés qu'une fois le correcteur confirmé.
        if ($rencontre) {
            $identite->execute([$corrige ? $ech['correcteur'] : $ech['eleve']]);
            $detail['partenaire'] = $identite->fetch() ?: null;
            $detail['exo'] = $ech['exo'];
        }
        if (!$corrige && $ech['etat'] === 'confirme') {
            $detail['code'] = $ech['code'];
        }
        if ($corrige && $ech['etat'] === 'confirme') {
            $detail['essais_restants'] = max(0, $s['config']['essaisCodeMax'] - $ech['essais']);
        }
        $vue['echange'] = $detail;
    }

    // Les exos comptés par le serveur : la page coche « valides » et ne coche jamais « non_valides »
    $requete = $pdo->prepare(
        "SELECT v.exo, EXISTS (SELECT 1 FROM ptp_echanges p WHERE p.eleve_id = v.user_id AND p.exo = v.exo
             AND p.etat = 'termine' AND p.verdict <> 'bon') AS rate
         FROM ptp_validations v WHERE v.user_id = ? ORDER BY v.exo"
    );
    $requete->execute([$moi]);
    $vue['valides'] = [];
    $vue['non_valides'] = [];
    foreach ($requete as $ligne) {
        if ($ligne['rate']) {
            $vue['non_valides'][] = $ligne['exo'];
        } elseif (!$e['exoEnAttente'] || $ligne['exo'] !== $e['exoPtp']) {    // pas pendant l'échange
            $vue['valides'][] = $ligne['exo'];
        }
    }
    $requete = $pdo->prepare('SELECT exo FROM ptp_entrainement WHERE user_id = ? ORDER BY exo');
    $requete->execute([$moi]);
    $vue['entraines'] = $requete->fetchAll(PDO::FETCH_COLUMN);
    $vue['a_noter'] = ptpEchangeANoter($pdo, $moi, $now) !== null;
    return $vue;
}

$donnees = lireCorpsJson();
$action = $donnees['action'] ?? null;
if (!is_string($action) || !in_array($action, PTP_ACTIONS, true)) {
    repondreJson(400, ['erreur' => "Action inconnue."]);
}
$texte = fn (string $cle): string => is_string($donnees[$cle] ?? null) ? $donnees[$cle] : '';

try {
    header('Cache-Control: no-store');

    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $moi = (int) $compte['id'];
    // La session n'est plus utile : on la libère pour ne pas faire attendre les autres onglets.
    session_write_close();

    // Poste partagé : si la session a changé de compte entre-temps, on ne fait rien.
    if (($donnees['utilisateur'] ?? null) !== $moi) {
        repondreJson(409, ['erreur' => "Cette page est ouverte pour un autre compte."]);
    }
    // Les échanges se font entre élèves.
    if ($compte['role'] !== 'eleve') {
        repondreJson(200, ['ok' => true, 'utilisateur' => $moi, 'actif' => false]);
    }

    $exo = $texte('exo');
    $copie = null;
    $eligible = null;
    if ($action === 'valider') {
        $eligible = strlen($exo) <= 100 && preg_match(PTP_FORMAT_EXO, $exo) ? ptpExoEligible($exo) : null;
        if ($eligible === null) {
            repondreJson(400, ['erreur' => "Exo inconnu."]);
        }
        $fichiers = $donnees['copie'] ?? [];
        if (!is_array($fichiers) || count($fichiers) !== count(array_filter($fichiers, 'is_string'))) {
            repondreJson(400, ['erreur' => "La copie du code est mal formée."]);
        }
        $copie = json_encode((object) $fichiers, JSON_UNESCAPED_UNICODE);
        if (strlen($copie) > PTP_COPIE_MAX) {
            repondreJson(400, ['erreur' => "La copie du code est trop grosse."]);
        }
    }
    // « ptp_toujours » : mode test, un échange à chaque exo éligible (config.local.php).
    $toujours = (chargerConfig()['ptp_toujours'] ?? false) === true;
    $rng = fn (): float => random_int(0, 999999999) / 1000000000;

    ptpVerrouiller($pdo);
    // Vérifié sous le verrou : aucun échange ne peut naître après la fermeture de la session.
    // Un refus, et non « actif : false » : sinon la page validerait l'exo elle-même.
    if (seanceDeCompte($pdo, $moi) === null) {
        repondreJson(403, ['erreur' => "La session est fermée."]);
    }

    $now = (int) floor(microtime(true) * 1000);
    $pdo->beginTransaction();
    $pdo->prepare('INSERT IGNORE INTO ptp_eleves (user_id) VALUES (?)')->execute([$moi]);

    $s = ptpCharger($pdo, $moi, $now, $toujours);
    $avant = $s;

    // Présence : après une absence, la durée de présence repart de zéro.
    if (!ptpPresent($s, $s['eleves'][$moi], $now)) {
        $s['eleves'][$moi]['presenceDepuis'] = $now;
    }
    ptpBattement($s, $moi, $now);
    ptpReparer($s);
    ptpTick($s, $now, $rng);

    $resultat = ['ok' => true];
    switch ($action) {
        case 'note':
            // La note reste anonyme : le correcteur n'en voit qu'un total (ses badges)
            $utile = $donnees['utile'] ?? null;
            $echange = is_bool($utile) ? ptpEchangeANoter($pdo, $moi, $now) : null;
            if ($echange !== null) {
                $pdo->prepare('UPDATE ptp_echanges SET utile = ? WHERE id = ?')->execute([(int) $utile, $echange]);
            }
            $resultat = ['ok' => $echange !== null];
            break;
        case 'valider':
            $deja = $pdo->prepare('SELECT 1 FROM ptp_validations WHERE user_id = ? AND exo = ?');
            $deja->execute([$moi, $exo]);
            if (!$deja->fetchColumn()) {    // un exo ne compte qu'une fois
                $resultat = ptpValiderExo($s, $moi, $now, $rng, $eligible, $exo, $copie);
                if ($resultat['ok']) {
                    $pdo->prepare('INSERT INTO ptp_validations (user_id, exo, valide_le) VALUES (?, ?, ?)')
                        ->execute([$moi, $exo, $now]);
                }
            }
            break;
        case 'entrainement':
            // Seulement pour un exo « non validé » : le parcours principal ne change pas
            $rate = $pdo->prepare(
                "SELECT 1 FROM ptp_echanges WHERE eleve_id = ? AND exo = ? AND etat = 'termine' AND verdict <> 'bon'"
            );
            $rate->execute([$moi, $exo]);
            $resultat = ['ok' => (bool) $rate->fetchColumn()];
            if ($resultat['ok']) {
                $pdo->prepare('INSERT IGNORE INTO ptp_entrainement (user_id, exo, reussi_le) VALUES (?, ?, ?)')
                    ->execute([$moi, $exo, $now]);
            }
            break;
        case 'confirmer':
            $resultat = ptpConfirmer($s, $moi, $now, $rng);
            break;
        case 'code':
            $resultat = ptpSaisirCode($s, $moi, $texte('code'));
            break;
        case 'avis':
            // Le choix se fait sur l'écran de l'élève corrigé, une fois le code saisi par le correcteur
            $ech = $s['echanges'][$s['eleves'][$moi]['echangeId'] ?? ''] ?? null;
            $resultat = $ech !== null && $ech['eleve'] === $moi
                ? ptpDonnerAvis($s, $ech['correcteur'], $texte('verdict'), '', $now)
                : ['ok' => false];
            break;
        case 'annuler':
            $resultat = ptpAnnuler($s, $moi);
            break;
        case 'relancer':
            ptpChargerDerniereCopie($pdo, $s, $moi);
            $resultat = ptpRelancer($s, $moi, $now, $rng);
            break;
    }

    ptpEnregistrer($pdo, $avant, $s, $now);
    $pdo->commit();

    // Les nouveaux échanges ont maintenant leur identifiant : on relit l'état enregistré.
    $s = ptpCharger($pdo, $moi, $now, $toujours);
    repondreJson(200, [
        'ok' => $resultat['ok'],
        'raison' => $resultat['raison'] ?? null,
        'utilisateur' => $moi,
        'actif' => true,
        'maintenant' => $now,
    ] + ptpVue($pdo, $s, $moi, $now));
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('ptp : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
