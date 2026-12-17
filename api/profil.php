<?php
declare(strict_types=1);

// Le compte connecté modifie son prénom, son nom et son e-mail.
// Requête : POST avec un corps JSON { utilisateur, prenom, nom, email, mot_de_passe }
//   « utilisateur » : le compte de la page (voir progression.php).
//   « mot_de_passe » : redemandé seulement si l'e-mail change (il sert à récupérer le compte).
// Réponses : 200 { ok, utilisateur: { id, prenom, nom, email, classe, role } }, 400 champs incorrects ou
//            mot de passe absent (avec « erreurs »), 401 personne n'est connecté, 403 mot de passe incorrect,
//            405 mauvaise méthode, 409 la page est à un autre compte, ou l'e-mail est déjà pris,
//            429 trop d'essais, 500 erreur du serveur.

require_once __DIR__ . '/moodle.php';
require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/validation-inscription.php';
require_once __DIR__ . '/verification-mot-de-passe.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();

// Les champs doivent être du texte (pas de tableau, de nombre ou de null)
function champTexte(array $donnees, string $champ): string
{
    return isset($donnees[$champ]) && is_string($donnees[$champ]) ? $donnees[$champ] : '';
}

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

    refuserSiCompteMoodle($pdo, $compte['id']); // nom et e-mail suivent Moodle

    // Mêmes règles qu'à l'inscription
    $erreurs = [];
    $email = strtolower(trim(champTexte($donnees, 'email')));
    if ($email === '' || strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $erreurs['email'] = "Entre une adresse e-mail valide.";
    }
    $prenom = trim(champTexte($donnees, 'prenom'));
    if ($prenom === '' || longueurTexte($prenom) > 100) {
        $erreurs['prenom'] = "Entre ton prénom (100 caractères maximum).";
    }
    $nom = trim(champTexte($donnees, 'nom'));
    if ($nom === '' || longueurTexte($nom) > 100) {
        $erreurs['nom'] = "Entre ton nom (100 caractères maximum).";
    }
    if ($erreurs) {
        repondreJson(400, ['erreur' => "Certains champs sont incorrects.", 'erreurs' => $erreurs]);
    }

    // Changer d'e-mail : le mot de passe est redemandé
    if ($email !== strtolower((string) $compte['email'])) {
        verifierMotDePasseDuCompte($pdo, $compte['id'], champTexte($donnees, 'mot_de_passe'), 'mot_de_passe');
    }

    $pdo->prepare('UPDATE users SET email = :email, prenom = :prenom, nom = :nom WHERE id = :id')
        ->execute([':email' => $email, ':prenom' => $prenom, ':nom' => $nom, ':id' => $compte['id']]);

    repondreJson(200, [
        'ok' => true,
        'utilisateur' => array_replace($compte, ['email' => $email, 'prenom' => $prenom, 'nom' => $nom]),
    ]);
} catch (PDOException $e) {
    // 1062 : doublon sur la clé unique de l'e-mail (la base tranche, même si deux demandes arrivent en même temps)
    if (($e->errorInfo[1] ?? 0) === 1062) {
        repondreJson(409, [
            'erreur' => "Certains champs sont incorrects.",
            'erreurs' => ['email' => "Un compte existe déjà avec cet e-mail."],
        ]);
    }
    error_log('profil : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
} catch (Throwable $e) {
    error_log('profil : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
