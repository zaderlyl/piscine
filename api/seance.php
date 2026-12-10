<?php
declare(strict_types=1);

// Les sessions de cours (« séances » dans le code : « session » désigne déjà la connexion PHP).
// Un prof (rôle « prof » ou « admin ») ouvre une session, qui a un code ; les autres comptes entrent avec ce code.
// Requête : POST avec un corps JSON { utilisateur, action, ... }
//   « utilisateur » : le compte de la page (voir progression.php). Actions :
//     etat                       où en est ce compte
//     rejoindre { code }         entrer dans la session ouverte
//     ouvrir { salle }           prof : ouvre sa session (ou redonne celle qu'il a déjà ouverte) ; salle : texte libre, facultatif (20 caractères)
//     fermer                     prof : ferme SA session et annule les échanges PTP en cours de cette session
//     annuler_echange { echange }  prof : arrête un échange en cours ; l'exo reste en attente
//     lancer_echange { eleve, correcteur }  prof : lance un échange entre deux élèves de SA session (ids des
//                                comptes) pour l'exo qui bloque l'élève corrigé ; le correcteur confirme comme
//                                pour un tirage, et les plafonds de corrections sont ignorés
// Plusieurs sessions peuvent être ouvertes en même temps : une par prof. Chaque prof voit les autres
// (réponse « autres », sans leur code) mais ne gère que la sienne. Un élève est dans une seule session
// à la fois : entrer avec un autre code le fait quitter la précédente.
// Réponses : 200 { ok, acces, ouverte, salle, seance, autres }. « acces » : ce compte peut utiliser la
//            plateforme (toujours vrai pour un prof ou un admin). « ouverte » : au moins une session est ouverte sur le
//            serveur. « salle » : celle de la session de ce compte (un prof : la sienne), donnée seulement
//            à un compte qui a accès (sinon null). « seance » : null, sauf pour un prof quand il a une
//            session ouverte : { code, salle, ouverte_le (ms), participants, entres (avec entree, ms, et reussis : nombre d'exos réussis), echanges } (voir
//            seances.php). « autres » : pour un prof, les sessions ouvertes par les autres profs
//            [{ prof, salle, ouverte_le (ms), participants }] ; absent pour un élève.
//            400 demande mal formée, code refusé ou échange impossible (« erreur » dit pourquoi), 401 personne n'est connecté,
//            403 action réservée aux profs, 405 mauvaise méthode, 409 la page est à un autre compte,
//            429 trop de codes faux, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/seances.php';
require_once __DIR__ . '/ptp-stockage.php';

const SEANCE_ACTIONS = ['etat', 'rejoindre', 'ouvrir', 'fermer', 'annuler_echange', 'lancer_echange'];
const SEANCE_ACTIONS_ADMIN = ['ouvrir', 'fermer', 'annuler_echange', 'lancer_echange'];

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();
$action = $donnees['action'] ?? null;
if (!is_string($action) || !in_array($action, SEANCE_ACTIONS, true)) {
    repondreJson(400, ['erreur' => "Action inconnue."]);
}

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $moi = (int) $compte['id'];
    session_write_close();

    // Poste partagé : si la session a changé de compte entre-temps, on ne fait rien.
    if (($donnees['utilisateur'] ?? null) !== $moi) {
        repondreJson(409, ['erreur' => "Cette page est ouverte pour un autre compte."]);
    }
    // Les rôles « prof » et « admin » gèrent chacun leur session ; seul « admin » gère aussi les comptes.
    $prof = in_array($compte['role'], ['prof', 'admin'], true);
    if (!$prof && in_array($action, SEANCE_ACTIONS_ADMIN, true)) {
        repondreJson(403, ['erreur' => "Réservé aux profs."]);
    }

    // Une seule écriture à la fois : deux ouvertures ne peuvent pas se croiser, et les codes faux
    // envoyés en même temps sont bien tous comptés. Verrou libéré à la fin du script.
    // Le nom contient celui de la base : le serveur MySQL de l'IUT est partagé.
    if ($action !== 'etat') {
        $requete = $pdo->prepare('SELECT GET_LOCK(?, 5)');
        $requete->execute(['seance_' . sha1(chargerConfig()['base']['nom'])]);
        if ((int) $requete->fetchColumn() !== 1) {
            throw new RuntimeException("Verrou de session indisponible.");
        }
    }

    $maSeance = $prof ? seanceDuProf($pdo, $moi) : null;
    if ($action === 'ouvrir' && $maSeance === null) {
        $salle = seanceNormaliserSalle($donnees['salle'] ?? null);
        if ($salle === false) {
            repondreJson(400, ['erreur' => "La salle doit être un texte."]);
        }
        $pdo->prepare('INSERT INTO seances (code, salle, ouverte_par) VALUES (?, ?, ?)')
            ->execute([seanceNouveauCode(), $salle, $moi]);
        $maSeance = seanceDuProf($pdo, $moi);
    }
    if ($action === 'fermer' && $maSeance !== null) {
        ptpVerrouiller($pdo);    // aucune demande PTP ne passe pendant la fermeture
        $pdo->beginTransaction();
        // Les participants restent enregistrés : les échanges de cette session sont encore retrouvés par eux
        ptpInterrompre(
            $pdo, (int) floor(microtime(true) * 1000),
            "La session est terminée : ton échange est annulé. Relance la recherche à la prochaine session.",
            "La session est terminée : l'échange est annulé.",
            null,
            $maSeance
        );
        // Par sécurité : personne de cette session ne reste occupé après la fermeture
        $pdo->prepare(
            "UPDATE ptp_eleves SET etat = 'libre', echange_id = NULL
             WHERE (echange_id IS NOT NULL OR etat <> 'libre')
               AND user_id IN (SELECT user_id FROM seance_participants WHERE seance_id = ?)"
        )->execute([$maSeance]);
        $pdo->prepare('UPDATE seances SET fermee_le = NOW() WHERE id = ?')->execute([$maSeance]);
        $pdo->commit();
        $maSeance = null;
    }
    if ($action === 'annuler_echange') {
        $echange = $donnees['echange'] ?? null;
        if (!is_int($echange) || $echange < 1) {
            repondreJson(400, ['erreur' => "Échange inconnu."]);
        }
        // Seulement un échange de sa propre session
        $membres = 'SELECT user_id FROM seance_participants WHERE seance_id = ' . (int) $maSeance;
        $requete = $pdo->prepare(
            "SELECT 1 FROM ptp_echanges WHERE id = ? AND (eleve_id IN ($membres) OR correcteur_id IN ($membres))"
        );
        $requete->execute([$echange]);
        if ($maSeance === null || $requete->fetchColumn() === false) {
            repondreJson(400, ['erreur' => "Échange introuvable dans ta session."]);
        }
        ptpVerrouiller($pdo);
        $pdo->beginTransaction();
        ptpInterrompre(
            $pdo, (int) floor(microtime(true) * 1000),
            "La personne qui gère la session a annulé ton échange. Relance la recherche.",
            "La personne qui gère la session a annulé l'échange.",
            $echange,
            $maSeance
        );
        $pdo->commit();
    }
    if ($action === 'lancer_echange') {
        $eleve = $donnees['eleve'] ?? null;
        $correcteur = $donnees['correcteur'] ?? null;
        if (!is_int($eleve) || $eleve < 1 || !is_int($correcteur) || $correcteur < 1) {
            repondreJson(400, ['erreur' => "Choisis l'élève et son correcteur."]);
        }
        // Les deux élèves doivent être dans sa propre session
        $requete = $pdo->prepare(
            "SELECT COUNT(*) FROM seance_participants i JOIN users u ON u.id = i.user_id
             WHERE i.seance_id = ? AND i.user_id IN (?, ?) AND u.role = 'eleve' AND u.actif = 1"
        );
        $requete->execute([(int) $maSeance, $eleve, $correcteur]);
        if ($maSeance === null || $eleve === $correcteur || (int) $requete->fetchColumn() !== 2) {
            repondreJson(400, ['erreur' => "Les deux élèves doivent être entrés dans ta session."]);
        }
        ptpVerrouiller($pdo);
        $pdo->beginTransaction();
        $now = (int) floor(microtime(true) * 1000);
        $rng = fn (): float => random_int(0, 999999999) / 1000000000;
        $s = ptpCharger($pdo, $moi, $now, false);
        $avant = $s;
        ptpReparer($s);
        ptpTick($s, $now, $rng);
        ptpChargerDerniereCopie($pdo, $s, $eleve);
        $resultat = ptpForcerEchange($s, $eleve, $correcteur, $now);
        if (!$resultat['ok']) {
            $pdo->rollBack();
            repondreJson(400, ['erreur' => $resultat['raison']]);
        }
        ptpEnregistrer($pdo, $avant, $s, $now);
        $pdo->commit();
    }
    if ($action === 'rejoindre') {
        $attente = seanceAttente($pdo, $moi);
        if ($attente !== null) {
            header('Retry-After: ' . $attente);
            repondreJson(429, ['erreur' => "Trop d'essais. Réessaie dans " . (int) ceil($attente / 60) . " min."]);
        }
        $code = is_string($donnees['code'] ?? null) ? seanceNormaliserCode($donnees['code']) : '';
        if ($code === '') {
            repondreJson(400, ['erreur' => "Entre le code de la session."]);
        }
        $requete = $pdo->prepare('SELECT id FROM seances WHERE code = ? AND fermee_le IS NULL');
        $requete->execute([$code]);
        $id = $requete->fetchColumn();
        if ($id === false) {
            $pdo->prepare('INSERT INTO tentatives_seance (user_id) VALUES (?)')->execute([$moi]);
            repondreJson(400, ['erreur' => "Code de session incorrect."]);
        }
        // Une seule session à la fois : entrer dans celle-ci fait quitter les autres sessions ouvertes
        $pdo->prepare(
            'DELETE p FROM seance_participants p JOIN seances s ON s.id = p.seance_id
             WHERE p.user_id = ? AND p.seance_id <> ? AND s.fermee_le IS NULL'
        )->execute([$moi, (int) $id]);
        $pdo->prepare('INSERT IGNORE INTO seance_participants (seance_id, user_id) VALUES (?, ?)')
            ->execute([(int) $id, $moi]);
        $pdo->prepare('DELETE FROM tentatives_seance WHERE user_id = ?')->execute([$moi]);
    }

    // La session de ce compte : celle qu'il a ouverte (prof) ou celle où il est entré (élève)
    $idSeance = $prof ? $maSeance : seanceDeCompte($pdo, $moi);
    $seance = $idSeance === null ? null : seanceParId($pdo, $idSeance);
    $detail = null;
    if ($prof && $seance !== null) {
        $detail = [
            'code' => $seance['code'], 'salle' => $seance['salle'], 'ouverte_le' => $seance['ouverte_le'],
            'participants' => $seance['participants'],
            'entres' => seanceEntres($pdo, (int) floor(microtime(true) * 1000), PTP_CONFIG['signalMs'], $seance['id']),
            'echanges' => seanceEchanges($pdo, PTP_ETATS_ACTIFS, $seance['id']),
        ];
    }
    $acces = $prof || $seance !== null;
    $reponse = [
        'ok' => true,
        'acces' => $acces,
        'ouverte' => uneSeanceEstOuverte($pdo),
        'salle' => $acces && $seance !== null ? $seance['salle'] : null,
        'seance' => $detail,
    ];
    if ($prof) {
        $reponse['autres'] = seancesDesAutres($pdo, $moi);
    }
    repondreJson(200, $reponse);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('seance : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
