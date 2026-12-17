<?php
declare(strict_types=1);

// Un nouveau code de récupération pour le compte connecté. L'ancien cesse de fonctionner.
// Requête : POST avec un corps JSON { mot_de_passe } : redemandé, pour que personne ne puisse
//           le faire sur un poste resté ouvert.
// Réponses : 200 { ok, code_recuperation } (donné ici seulement), 400 mot de passe absent,
//            401 personne n'est connecté, 403 mot de passe incorrect, 405 mauvaise méthode,
//            429 trop d'essais, 500 erreur du serveur.

require_once __DIR__ . '/moodle.php';
require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/code-recuperation.php';

// La même limite qu'à la connexion, et le même compteur : c'est le même mot de passe qu'on devine.
const ESSAIS_MAX = 5;
const FENETRE_MINUTES = 15;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();
$motDePasse = is_string($donnees['mot_de_passe'] ?? null) ? $donnees['mot_de_passe'] : '';

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $connecte = compteConnecte($pdo);
    if ($connecte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    refuserSiCompteMoodle($pdo, $connecte['id']);
    if ($motDePasse === '') {
        $message = "Entre ton mot de passe.";
        repondreJson(400, ['erreur' => $message, 'erreurs' => ['mot_de_passe' => $message]]);
    }

    $requete = $pdo->prepare('SELECT email, mot_de_passe_hash FROM users WHERE id = :id');
    $requete->execute([':id' => $connecte['id']]);
    $compte = $requete->fetch();
    $email = $compte['email'];

    // Un seul essai à la fois par e-mail (même verrou qu'à la connexion).
    $requete = $pdo->prepare('SELECT GET_LOCK(:verrou, 5)');
    $requete->execute([':verrou' => 'piscine_cnx_' . sha1($email)]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou de connexion indisponible.");
    }

    $requete = $pdo->prepare(
        'SELECT COUNT(*) AS nombre,
                TIMESTAMPDIFF(SECOND, NOW(), MIN(date_tentative) + INTERVAL ' . FENETRE_MINUTES . ' MINUTE) AS attente
         FROM tentatives_connexion
         WHERE email = :email AND date_tentative > NOW() - INTERVAL ' . FENETRE_MINUTES . ' MINUTE'
    );
    $requete->execute([':email' => $email]);
    $echecs = $requete->fetch();

    if ((int) $echecs['nombre'] >= ESSAIS_MAX) {
        $attente = max(1, (int) $echecs['attente']);
        header('Retry-After: ' . $attente);
        $minutes = (int) ceil($attente / 60);
        repondreJson(429, ['erreur' => "Trop d'essais. Réessaie dans $minutes min."]);
    }

    if (!password_verify($motDePasse, $compte['mot_de_passe_hash'])) {
        $pdo->prepare('INSERT INTO tentatives_connexion (email, ip) VALUES (:email, :ip)')
            ->execute([':email' => $email, ':ip' => substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45)]);
        $message = "Mot de passe incorrect.";
        repondreJson(403, ['erreur' => $message, 'erreurs' => ['mot_de_passe' => $message]]);
    }

    $code = genererCodeRecuperation();
    $pdo->prepare('UPDATE users SET code_recuperation_hash = :hash WHERE id = :id')
        ->execute([':hash' => hacherCodeRecuperation($code), ':id' => $connecte['id']]);
    $pdo->prepare('DELETE FROM tentatives_connexion WHERE email = :email')->execute([':email' => $email]);

    repondreJson(200, ['ok' => true, 'code_recuperation' => $code]);
} catch (Throwable $e) {
    error_log('nouveau-code : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
