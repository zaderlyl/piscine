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
//     avis      { verdict, commentaire }  verdict : bon, erreur ou doute
//     annuler | relancer                  l'élève annule ou relance sa recherche
// Réponses : 200 { ok, raison, utilisateur, actif, maintenant, moi, echange, dernier_avis }
//            (heures en millisecondes, données par le serveur ; ok faux : action refusée),
//            400 demande mal formée, 401 personne n'est connecté, 405 mauvaise méthode,
//            409 la page est à un autre compte, 500 erreur du serveur.
// Le code à 6 chiffres n'est envoyé qu'au correcteur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/ptp-stockage.php';

const PTP_FORMAT_EXO = '#^[a-z0-9_-]+(/[a-z0-9_-]+)+$#iD';
const PTP_COPIE_MAX = 200000;        // octets
const PTP_COMMENTAIRE_MAX = 4000;    // octets
const PTP_ACTIONS = ['signal', 'valider', 'confirmer', 'code', 'avis', 'annuler', 'relancer'];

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

// Ce que $moi a le droit de savoir.
function ptpVue(PDO $pdo, array $s, int $moi): array
{
    $e = $s['eleves'][$moi];
    $vue = [
        'moi' => [
            'etat' => $e['etat'],
            'bloque' => $e['exoEnAttente'] ? $e['exoPtp'] : null,    // l'exo qui attend son échange
            'a_refaire' => $e['aRefaire'],
            'message' => $e['message'],
        ],
        'echange' => null,
        'dernier_avis' => null,
    ];
    $identite = $pdo->prepare('SELECT prenom, nom FROM users WHERE id = ?');

    $echId = $e['echangeId'];
    if ($echId !== null && isset($s['echanges'][$echId])) {
        $ech = $s['echanges'][$echId];
        $corrige = $ech['eleve'] === $moi;
        $rencontre = in_array($ech['etat'], ['confirme', 'en_cours', 'appel_prof'], true);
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
        if (!$corrige && $ech['etat'] === 'en_cours') {
            $requete = $pdo->prepare('SELECT copie FROM ptp_echanges WHERE id = ?');
            $requete->execute([(int) substr($echId, 1)]);
            $detail['copie'] = (object) ptpEnListe($requete->fetchColumn() ?: null);
        }
        $vue['echange'] = $detail;
    }

    $requete = $pdo->prepare(
        "SELECT p.exo, p.verdict, p.commentaire, p.termine_le, u.prenom, u.nom
         FROM ptp_echanges p LEFT JOIN users u ON u.id = p.correcteur_id
         WHERE p.eleve_id = ? AND p.etat = 'termine' ORDER BY p.termine_le DESC, p.id DESC LIMIT 1"
    );
    $requete->execute([$moi]);
    if ($avis = $requete->fetch()) {
        $avis['termine_le'] = (int) $avis['termine_le'];
        $vue['dernier_avis'] = $avis;
    }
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
    if ($action === 'avis' && strlen($texte('commentaire')) > PTP_COMMENTAIRE_MAX) {
        repondreJson(400, ['erreur' => "Le commentaire est trop long."]);
    }
    // « ptp_toujours » : mode test, un échange à chaque exo éligible (config.local.php).
    $toujours = (chargerConfig()['ptp_toujours'] ?? false) === true;
    $rng = fn (): float => random_int(0, 999999999) / 1000000000;

    // Une seule demande PTP à la fois : deux tirages ne peuvent pas réserver la même personne.
    // Le nom contient celui de la base : le serveur MySQL de l'IUT est partagé.
    $requete = $pdo->prepare('SELECT GET_LOCK(?, 5)');
    $requete->execute(['ptp_' . sha1(chargerConfig()['base']['nom'])]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou PTP indisponible.");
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
        case 'valider':
            $deja = $pdo->prepare('SELECT 1 FROM ptp_validations WHERE user_id = ? AND exo = ?');
            $deja->execute([$moi, $exo]);
            if ($s['eleves'][$moi]['aRefaire'] === $exo) {
                $resultat = ptpExoRefait($s, $moi, $exo);
            } elseif (!$deja->fetchColumn()) {    // un exo ne compte qu'une fois
                $resultat = ptpValiderExo($s, $moi, $now, $rng, $eligible, $exo, $copie);
                if ($resultat['ok']) {
                    $pdo->prepare('INSERT INTO ptp_validations (user_id, exo, valide_le) VALUES (?, ?, ?)')
                        ->execute([$moi, $exo, $now]);
                }
            }
            break;
        case 'confirmer':
            $resultat = ptpConfirmer($s, $moi, $now, $rng);
            break;
        case 'code':
            $resultat = ptpSaisirCode($s, $moi, $texte('code'));
            break;
        case 'avis':
            $resultat = ptpDonnerAvis($s, $moi, $texte('verdict'), trim($texte('commentaire')), $now);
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
    ] + ptpVue($pdo, $s, $moi));
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('ptp : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
