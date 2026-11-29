<?php
declare(strict_types=1);

// Qui est connecté ?
// Requête : GET
// Réponses : 200 { utilisateur: { id, prenom, nom, role } }, 401 personne n'est connecté,
//            405 mauvaise méthode, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/bdd.php';
require_once __DIR__ . '/session.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise GET."]);
}

try {
    // La réponse dépend de la personne : elle ne doit pas être mise en cache.
    header('Cache-Control: no-store');

    $id = idUtilisateurConnecte();
    if ($id === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }

    // Le compte est relu à chaque fois : supprimé ou désactivé, il perd sa session.
    $requete = connecterBase()->prepare(
        'SELECT prenom, nom, role FROM users WHERE id = :id AND actif = 1'
    );
    $requete->execute([':id' => $id]);
    $compte = $requete->fetch();
    if (!$compte) {
        fermerSession();
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }

    repondreJson(200, ['utilisateur' => ['id' => $id] + $compte]);
} catch (Throwable $e) {
    error_log('moi : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
