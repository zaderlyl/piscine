<?php
declare(strict_types=1);

// Le pseudo GitHub du compte connecté : facultatif, saisi à la main, PAS vérifié, ne sert jamais à se connecter.
// Requêtes : GET, pour le lire (champ facultatif « utilisateur » dans l'adresse : le compte de la page)
//            POST avec un corps JSON { utilisateur, pseudo }, pour l'enregistrer ; un pseudo vide le retire.
// Réponses : 200 { utilisateur, pseudo } (pseudo : texte, ou null s'il n'y en a pas),
//            400 identifiant invalide ou pseudo incorrect (avec « erreurs »), 401 personne n'est connecté,
//            405 mauvaise méthode, 409 la page est à un autre compte, 500 erreur du serveur.
// Cette colonne n'est lue que par ce script : sans la migration 008, seul ce script échoue.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/github-pseudo.php';

$methode = $_SERVER['REQUEST_METHOD'] ?? '';
if ($methode !== 'GET' && $methode !== 'POST') {
    header('Allow: GET, POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise GET ou POST."]);
}

// Le compte auquel la page est destinée : null s'il n'est pas donné, faux s'il est invalide.
function compteDemande(string $methode, array $corps)
{
    $valeur = $methode === 'POST' ? ($corps['utilisateur'] ?? null) : ($_GET['utilisateur'] ?? null);
    if ($valeur === null) {
        return null;
    }
    if ($methode === 'POST') {
        return is_int($valeur) ? $valeur : false;
    }
    return is_string($valeur) && ctype_digit($valeur) ? (int) $valeur : false;
}

$corps = $methode === 'POST' ? lireCorpsJson() : [];

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $moi = (int) $compte['id'];

    // Poste partagé : si la session a changé de compte entre-temps, on ne montre ni ne change rien.
    $demande = compteDemande($methode, $corps);
    if ($demande === false) {
        repondreJson(400, ['erreur' => "Identifiant de compte invalide."]);
    }
    if ($demande !== null && $demande !== $moi) {
        repondreJson(409, ['erreur' => "Cette page est ouverte pour un autre compte."]);
    }

    if ($methode === 'POST') {
        if (!isset($corps['pseudo']) || !is_string($corps['pseudo'])) {
            repondreJson(400, ['erreur' => "Il manque le pseudo.", 'erreurs' => ['pseudo' => "Entre ton pseudo GitHub."]]);
        }
        $pseudo = nettoyerPseudoGithub($corps['pseudo']);
        if ($pseudo !== '' && !pseudoGithubValide($pseudo)) {
            repondreJson(400, [
                'erreur' => "Ce pseudo n'est pas valide.",
                'erreurs' => ['pseudo' => "Pseudo GitHub invalide : des lettres, des chiffres et des tirets (39 caractères au maximum)."],
            ]);
        }
        $pdo->prepare('UPDATE users SET github = :github WHERE id = :id')
            ->execute([':github' => $pseudo === '' ? null : $pseudo, ':id' => $moi]);
    }

    $requete = $pdo->prepare('SELECT github FROM users WHERE id = :id');
    $requete->execute([':id' => $moi]);
    $github = $requete->fetchColumn();
    repondreJson(200, ['utilisateur' => $moi, 'pseudo' => is_string($github) && $github !== '' ? $github : null]);
} catch (Throwable $e) {
    error_log('github : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
