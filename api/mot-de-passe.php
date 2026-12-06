<?php
declare(strict_types=1);

// Le compte connecté change son mot de passe.
// Requête : POST avec un corps JSON { utilisateur, ancien_mot_de_passe, nouveau_mot_de_passe }
//   « utilisateur » : le compte de la page (voir progression.php).
// Réponses : 200 { ok }, 400 champ absent ou nouveau mot de passe refusé (avec « erreurs »),
//            401 personne n'est connecté, 403 ancien mot de passe incorrect, 405 mauvaise méthode,
//            409 la page est à un autre compte, 429 trop d'essais, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/validation-inscription.php';
require_once __DIR__ . '/verification-mot-de-passe.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();
// Les mots de passe ne sont pas nettoyés : les espaces en font partie
$ancien = is_string($donnees['ancien_mot_de_passe'] ?? null) ? $donnees['ancien_mot_de_passe'] : '';
$nouveau = is_string($donnees['nouveau_mot_de_passe'] ?? null) ? $donnees['nouveau_mot_de_passe'] : '';

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    // Poste partagé : si la session a changé de compte entre-temps, on ne change rien.
    if (($donnees['utilisateur'] ?? null) !== $compte['id']) {
        repondreJson(409, ['erreur' => "Cette page est ouverte pour un autre compte."]);
    }

    // Le nouveau mot de passe suit les règles de l'inscription ; il doit être différent de l'ancien
    $erreur = erreurMotDePasse($nouveau);
    if ($erreur === null && $nouveau === $ancien) {
        $erreur = "Choisis un mot de passe différent de l'actuel.";
    }
    if ($erreur !== null) {
        repondreJson(400, ['erreur' => $erreur, 'erreurs' => ['nouveau_mot_de_passe' => $erreur]]);
    }

    verifierMotDePasseDuCompte($pdo, $compte['id'], $ancien, 'ancien_mot_de_passe');

    $pdo->prepare('UPDATE users SET mot_de_passe_hash = :hash WHERE id = :id')
        ->execute([':hash' => password_hash($nouveau, PASSWORD_DEFAULT), ':id' => $compte['id']]);

    repondreJson(200, ['ok' => true]);
} catch (Throwable $e) {
    error_log('mot-de-passe : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
