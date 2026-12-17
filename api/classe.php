<?php
declare(strict_types=1);

// L'élève connecté choisit ou change sa classe.
// Requête : POST avec un corps JSON { utilisateur, classe }
//   « utilisateur » : le compte de la page (voir progression.php).
// Réponses : 200 { ok, utilisateur: { id, prenom, nom, email, classe, role } }, 400 classe hors de la liste,
//            401 personne n'est connecté, 403 compte prof, 405 mauvaise méthode,
//            409 la page est à un autre compte, 500 erreur du serveur.

require_once __DIR__ . '/moodle.php';
require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/classes.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();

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
    if ($compte['role'] !== 'eleve') {
        repondreJson(403, ['erreur' => "Seuls les élèves ont une classe."]);
    }

    // La classe d'un compte Moodle vient de sa cohorte ; sans cohorte reconnue, l'élève la choisit une fois.
    if ($compte['classe'] !== null) {
        refuserSiCompteMoodle($pdo, $compte['id']);
    }

    $classe = $donnees['classe'] ?? null;
    if (!classeValide($classe)) {
        repondreJson(400, ['erreur' => MESSAGE_CLASSE, 'erreurs' => ['classe' => MESSAGE_CLASSE]]);
    }

    $pdo->prepare('UPDATE users SET classe = :classe WHERE id = :id')
        ->execute([':classe' => $classe, ':id' => $compte['id']]);

    repondreJson(200, ['ok' => true, 'utilisateur' => array_replace($compte, ['classe' => $classe])]);
} catch (Throwable $e) {
    error_log('classe : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
