<?php
declare(strict_types=1);

// Session de connexion de Piscine.
// Usage dans un fichier de l'API (avant toute réponse) :
//     require_once __DIR__ . '/session.php';
//     demarrerSession();
//     ouvrirSessionUtilisateur($id);   // après vérification du mot de passe
//     $id = idUtilisateurConnecte();   // null si personne n'est connecté
//     $compte = compteConnecte($pdo);  // idem, mais vérifie le compte en base
//     fermerSession();

require_once __DIR__ . '/bdd.php';
require_once __DIR__ . '/moodle.php';

// Une connexion dure 24 h, comptées depuis la saisie du mot de passe.
const DUREE_SESSION = 86400;

// Chemin du cookie : le dossier de l'application, parent de api/.
// Sur le serveur de l'IUT, le domaine est partagé entre les élèves : le cookie
// ne doit pas être envoyé aux sites des autres (ex. « /~prenom.nom/piscine/ »).
function cheminCookie(): string
{
    $dossier = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/x.php', 2));
    return rtrim($dossier, '/') . '/';
}

function optionsCookie(): array
{
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    return [
        'path' => cheminCookie(),
        'secure' => $https,      // en local (HTTP), un cookie « Secure » ne serait pas renvoyé
        'httponly' => true,      // illisible par le JavaScript
        'samesite' => 'Lax',
    ];
}

function demarrerSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.gc_maxlifetime', (string) DUREE_SESSION);
    ini_set('session.use_strict_mode', '1');    // refuse un identifiant de session inventé par le client
    ini_set('session.use_only_cookies', '1');
    session_name('piscine_session');
    session_set_cookie_params(optionsCookie() + ['lifetime' => DUREE_SESSION]);
    if (!session_start()) {
        throw new RuntimeException("Impossible de démarrer la session.");
    }

    // La limite des 24 h est aussi vérifiée par le serveur, sans se fier au cookie.
    if (isset($_SESSION['connecte_le']) && time() - $_SESSION['connecte_le'] >= DUREE_SESSION) {
        $_SESSION = [];
        session_regenerate_id(true);
    }
}

// $parMoodle : connexion venue de Moodle (voir compteConnecte).
function ouvrirSessionUtilisateur(int $id, bool $parMoodle = false): void
{
    demarrerSession();
    // Nouvel identifiant à la connexion (contre la fixation de session)
    session_regenerate_id(true);
    $_SESSION = ['utilisateur_id' => $id, 'connecte_le' => time()] + ($parMoodle ? ['par_moodle' => true] : []);
}

function idUtilisateurConnecte(): ?int
{
    demarrerSession();
    return isset($_SESSION['utilisateur_id']) ? (int) $_SESSION['utilisateur_id'] : null;
}

// Le compte connecté ({ id, prenom, nom, email, classe, role }), ou null.
// À utiliser dans tout script réservé aux connectés : le compte est relu à chaque fois,
// et s'il a été supprimé ou désactivé, sa session est fermée.
function compteConnecte(PDO $pdo): ?array
{
    $id = idUtilisateurConnecte();
    if ($id === null) {
        return null;
    }
    $requete = $pdo->prepare('SELECT prenom, nom, email, classe, role FROM users WHERE id = :id AND actif = 1');
    $requete->execute([':id' => $id]);
    $compte = $requete->fetch();
    // Un compte relié à Moodle n'accepte que les sessions ouvertes par Moodle : celle que quelqu'un aurait
    // gardée d'avant le rattachement, en ayant créé le compte avec l'e-mail d'un autre, s'arrête ici.
    if (!$compte || (empty($_SESSION['par_moodle']) && compteVientDeMoodle($pdo, $id))) {
        fermerSession();
        return null;
    }
    return ['id' => $id] + $compte;
}

function fermerSession(): void
{
    demarrerSession();
    $_SESSION = [];
    setcookie(session_name(), '', optionsCookie() + ['expires' => time() - 3600]);
    session_destroy();
}
