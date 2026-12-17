<?php
declare(strict_types=1);

// Redemande le mot de passe du compte connecté avant une action sensible (changer son e-mail ou son
// mot de passe, supprimer son compte) : personne ne doit pouvoir le faire sur un poste resté ouvert.
// Usage (après compteConnecte) :
//     require_once __DIR__ . '/verification-mot-de-passe.php';
//     $compte = verifierMotDePasseDuCompte($pdo, $connecte['id'], $motDePasse, 'mot_de_passe');
// Répond et arrête le script si le mot de passe est absent (400), incorrect (403) ou si
// les essais sont trop nombreux (429). Sinon renvoie { email, mot_de_passe_hash } du compte.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/moodle.php';

// La même limite qu'à la connexion, et le même compteur : c'est le même mot de passe qu'on devine.
const ESSAIS_MAX_MOT_DE_PASSE = 5;
const FENETRE_MINUTES_MOT_DE_PASSE = 15;

// $champ : le nom du champ du formulaire où afficher l'erreur
function verifierMotDePasseDuCompte(PDO $pdo, int $id, string $motDePasse, string $champ): array
{
    refuserSiCompteMoodle($pdo, $id);
    if ($motDePasse === '') {
        $message = "Entre ton mot de passe.";
        repondreJson(400, ['erreur' => $message, 'erreurs' => [$champ => $message]]);
    }

    $requete = $pdo->prepare('SELECT email, mot_de_passe_hash FROM users WHERE id = :id');
    $requete->execute([':id' => $id]);
    $compte = $requete->fetch();
    if ($compte === false) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $email = $compte['email'];

    // Un seul essai à la fois par e-mail (même verrou qu'à la connexion).
    $requete = $pdo->prepare('SELECT GET_LOCK(:verrou, 5)');
    $requete->execute([':verrou' => 'piscine_cnx_' . sha1($email)]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou de connexion indisponible.");
    }

    $requete = $pdo->prepare(
        'SELECT COUNT(*) AS nombre,
                TIMESTAMPDIFF(SECOND, NOW(), MIN(date_tentative) + INTERVAL ' . FENETRE_MINUTES_MOT_DE_PASSE . ' MINUTE) AS attente
         FROM tentatives_connexion
         WHERE email = :email AND date_tentative > NOW() - INTERVAL ' . FENETRE_MINUTES_MOT_DE_PASSE . ' MINUTE'
    );
    $requete->execute([':email' => $email]);
    $echecs = $requete->fetch();

    if ((int) $echecs['nombre'] >= ESSAIS_MAX_MOT_DE_PASSE) {
        $attente = max(1, (int) $echecs['attente']);
        header('Retry-After: ' . $attente);
        $minutes = (int) ceil($attente / 60);
        repondreJson(429, ['erreur' => "Trop d'essais. Réessaie dans $minutes min."]);
    }

    if (!password_verify($motDePasse, $compte['mot_de_passe_hash'])) {
        $pdo->prepare('INSERT INTO tentatives_connexion (email, ip) VALUES (:email, :ip)')
            ->execute([':email' => $email, ':ip' => substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45)]);
        $message = "Mot de passe incorrect.";
        repondreJson(403, ['erreur' => $message, 'erreurs' => [$champ => $message]]);
    }

    $pdo->prepare('DELETE FROM tentatives_connexion WHERE email = :email')->execute([':email' => $email]);
    return $compte;
}
