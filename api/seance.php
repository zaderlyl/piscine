<?php
declare(strict_types=1);

// Les sessions de cours (« séances » dans le code : « session » désigne déjà la connexion PHP).
// L'admin ouvre une session, qui a un code ; les autres comptes entrent avec ce code.
// Requête : POST avec un corps JSON { utilisateur, action, ... }
//   « utilisateur » : le compte de la page (voir progression.php). Actions :
//     etat                       où en est ce compte
//     rejoindre { code }         entrer dans la session ouverte
//     ouvrir { salle }           admin : ouvre une session (ou redonne celle qui est ouverte) ; salle : texte libre, facultatif (20 caractères)
//     fermer                     admin : ferme la session ouverte et annule les échanges PTP en cours
//     annuler_echange { echange }  admin : arrête un échange en cours ; l'exo reste en attente
// Réponses : 200 { ok, acces, ouverte, salle, seance }. « acces » : ce compte peut utiliser la plateforme
//            (toujours vrai pour l'admin). « salle » : celle de la session ouverte, donnée seulement à un
//            compte qui a accès (sinon null). « seance » : null, sauf pour l'admin quand une session
//            est ouverte : { code, salle, ouverte_le (ms), participants, entres, echanges } (voir seances.php).
//            400 demande mal formée ou code refusé, 401 personne n'est connecté,
//            403 action réservée à l'admin, 405 mauvaise méthode, 409 la page est à un autre compte,
//            429 trop de codes faux, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/seances.php';
require_once __DIR__ . '/ptp-stockage.php';

const SEANCE_ACTIONS = ['etat', 'rejoindre', 'ouvrir', 'fermer', 'annuler_echange'];
const SEANCE_ACTIONS_ADMIN = ['ouvrir', 'fermer', 'annuler_echange'];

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
    $admin = $compte['role'] === 'admin';
    if (!$admin && in_array($action, SEANCE_ACTIONS_ADMIN, true)) {
        repondreJson(403, ['erreur' => "Réservé à l'admin."]);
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

    if ($action === 'ouvrir' && seanceOuverte($pdo) === null) {
        $salle = seanceNormaliserSalle($donnees['salle'] ?? null);
        if ($salle === false) {
            repondreJson(400, ['erreur' => "La salle doit être un texte."]);
        }
        $pdo->prepare('INSERT INTO seances (code, salle, ouverte_par) VALUES (?, ?, ?)')
            ->execute([seanceNouveauCode(), $salle, $moi]);
    }
    if ($action === 'fermer') {
        ptpVerrouiller($pdo);    // aucune demande PTP ne passe pendant la fermeture
        $pdo->beginTransaction();
        $pdo->exec('UPDATE seances SET fermee_le = NOW() WHERE fermee_le IS NULL');
        ptpInterrompre(
            $pdo, (int) floor(microtime(true) * 1000),
            "La session est terminée : ton échange est annulé. Relance la recherche à la prochaine session.",
            "La session est terminée : l'échange est annulé."
        );
        // Par sécurité : personne ne reste occupé après la fermeture
        $pdo->exec("UPDATE ptp_eleves SET etat = 'libre', echange_id = NULL WHERE echange_id IS NOT NULL OR etat <> 'libre'");
        $pdo->commit();
    }
    if ($action === 'annuler_echange') {
        $echange = $donnees['echange'] ?? null;
        if (!is_int($echange) || $echange < 1) {
            repondreJson(400, ['erreur' => "Échange inconnu."]);
        }
        ptpVerrouiller($pdo);
        $pdo->beginTransaction();
        ptpInterrompre(
            $pdo, (int) floor(microtime(true) * 1000),
            "La personne qui gère la session a annulé ton échange. Relance la recherche.",
            "La personne qui gère la session a annulé l'échange.",
            $echange
        );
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
        $pdo->prepare('INSERT IGNORE INTO seance_participants (seance_id, user_id) VALUES (?, ?)')
            ->execute([(int) $id, $moi]);
        $pdo->prepare('DELETE FROM tentatives_seance WHERE user_id = ?')->execute([$moi]);
    }

    $ouverte = seanceOuverte($pdo);
    $detail = null;
    if ($admin && $ouverte !== null) {
        $detail = $ouverte + [
            'entres' => seanceEntres($pdo, (int) floor(microtime(true) * 1000), PTP_CONFIG['signalMs']),
            'echanges' => seanceEchanges($pdo, PTP_ETATS_ACTIFS),
        ];
    }
    $acces = $admin || seanceDeCompte($pdo, $moi) !== null;
    repondreJson(200, [
        'ok' => true,
        'acces' => $acces,
        'ouverte' => $ouverte !== null,
        'salle' => $acces && $ouverte !== null ? $ouverte['salle'] : null,
        'seance' => $detail,
    ]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('seance : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
