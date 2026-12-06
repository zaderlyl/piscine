<?php
declare(strict_types=1);

// Le compte connecté supprime son propre compte et toutes ses données (progression, PTP, sessions de cours).
// Requête : POST avec un corps JSON { utilisateur, mot_de_passe, confirmation }
//   « utilisateur » : le compte de la page (voir progression.php).
//   « confirmation » : le mot « SUPPRIMER », écrit par l'élève.
// Réponses : 200 { ok } (la session est fermée), 400 mot de passe absent ou confirmation incorrecte
//            (avec « erreurs »), 401 personne n'est connecté, 403 mot de passe incorrect ou compte admin,
//            405 mauvaise méthode, 409 la page est à un autre compte, 429 trop d'essais,
//            500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/suppression-compte.php';
require_once __DIR__ . '/verification-mot-de-passe.php';

const MOT_CONFIRMATION = 'SUPPRIMER';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();
$motDePasse = is_string($donnees['mot_de_passe'] ?? null) ? $donnees['mot_de_passe'] : '';
$confirmation = is_string($donnees['confirmation'] ?? null) ? trim($donnees['confirmation']) : '';

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    // Poste partagé : si la session a changé de compte entre-temps, on ne supprime rien.
    if (($donnees['utilisateur'] ?? null) !== $compte['id']) {
        repondreJson(409, ['erreur' => "Cette page est ouverte pour un autre compte."]);
    }
    // Le compte admin se supprime depuis la base, pas d'ici : on ne veut pas se retrouver sans admin.
    if ($compte['role'] === 'admin') {
        repondreJson(403, ['erreur' => "Le compte admin ne peut pas être supprimé depuis cette page."]);
    }
    if ($confirmation !== MOT_CONFIRMATION) {
        $message = "Écris " . MOT_CONFIRMATION . " pour confirmer.";
        repondreJson(400, ['erreur' => $message, 'erreurs' => ['confirmation' => $message]]);
    }

    $verifie = verifierMotDePasseDuCompte($pdo, $compte['id'], $motDePasse, 'mot_de_passe');
    supprimerCompte(
        $pdo,
        ['id' => $compte['id'], 'email' => $verifie['email'], 'prenom' => $compte['prenom']],
        (int) floor(microtime(true) * 1000)
    );
    fermerSession();

    repondreJson(200, ['ok' => true]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('supprimer-compte : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
