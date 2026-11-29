<?php
declare(strict_types=1);

// Déconnexion.
// Requête : POST, sans corps. POST seulement : un simple lien ou une image ne doit pas déconnecter.
// Réponses : 200 déconnecté (même si personne n'était connecté), 405 mauvaise méthode,
//            500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

try {
    fermerSession();
    repondreJson(200, ['ok' => true]);
} catch (Throwable $e) {
    error_log('deconnexion : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
