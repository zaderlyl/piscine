<?php
declare(strict_types=1);

// Connexion d'un compte.
// Requête : POST avec un corps JSON { email, mot_de_passe }
// Réponses : 200 connecté, 400 champs manquants, 401 e-mail ou mot de passe incorrect,
//            403 compte désactivé, 405 mauvaise méthode, 429 trop d'essais, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/bdd.php';
require_once __DIR__ . '/session.php';

// Après ESSAIS_MAX échecs sur un même e-mail en FENETRE_MINUTES, la connexion est bloquée
// jusqu'à ce que le plus ancien de ces échecs sorte de la fenêtre.
const ESSAIS_MAX = 5;
const FENETRE_MINUTES = 15;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();
$email = is_string($donnees['email'] ?? null) ? strtolower(trim($donnees['email'])) : '';
$motDePasse = is_string($donnees['mot_de_passe'] ?? null) ? $donnees['mot_de_passe'] : '';

$erreurs = [];
if ($email === '' || strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $erreurs['email'] = "Entre une adresse e-mail valide.";
}
if ($motDePasse === '') {
    $erreurs['mot_de_passe'] = "Entre ton mot de passe.";
}
if ($erreurs) {
    repondreJson(400, ['erreur' => "Certains champs sont incorrects.", 'erreurs' => $erreurs]);
}

// Note l'échec puis répond 401, toujours avec le même message : on ne dit pas si le compte existe.
function refuser(PDO $pdo, string $email)
{
    $requete = $pdo->prepare('INSERT INTO tentatives_connexion (email, ip) VALUES (:email, :ip)');
    $requete->execute([':email' => $email, ':ip' => substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45)]);
    repondreJson(401, ['erreur' => "E-mail ou mot de passe incorrect."]);
}

try {
    $pdo = connecterBase();

    // Un seul essai à la fois par e-mail : sinon des requêtes envoyées en même temps
    // passeraient toutes avant que les échecs soient comptés. Verrou libéré à la fin du script.
    $requete = $pdo->prepare('SELECT GET_LOCK(:verrou, 5)');
    $requete->execute([':verrou' => 'piscine_cnx_' . sha1($email)]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou de connexion indisponible.");
    }

    // Les essais de plus d'un jour ne servent plus : on ne garde pas e-mails et IP inutilement.
    $pdo->exec('DELETE FROM tentatives_connexion WHERE date_tentative < NOW() - INTERVAL 1 DAY');

    // Les dates sont comparées par la base, pour ne pas dépendre du fuseau horaire de PHP.
    $requete = $pdo->prepare(
        'SELECT COUNT(*) AS nombre,
                TIMESTAMPDIFF(SECOND, NOW(), MIN(date_tentative) + INTERVAL ' . FENETRE_MINUTES . ' MINUTE) AS attente
         FROM tentatives_connexion
         WHERE email = :email AND date_tentative > NOW() - INTERVAL ' . FENETRE_MINUTES . ' MINUTE'
    );
    $requete->execute([':email' => $email]);
    $echecs = $requete->fetch();

    // Pendant le blocage, les essais ne sont pas notés : le délai ne s'allonge pas.
    if ((int) $echecs['nombre'] >= ESSAIS_MAX) {
        $attente = max(1, (int) $echecs['attente']);
        header('Retry-After: ' . $attente);
        $minutes = (int) ceil($attente / 60);
        repondreJson(429, ['erreur' => "Trop d'essais. Réessaie dans $minutes min."]);
    }

    $requete = $pdo->prepare(
        'SELECT id, prenom, nom, classe, role, actif, mot_de_passe_hash FROM users WHERE email = :email'
    );
    $requete->execute([':email' => $email]);
    $compte = $requete->fetch();

    if (!$compte) {
        // Calcul pour rien, aussi long qu'une vérification : le temps de réponse ne trahit rien.
        password_hash($motDePasse, PASSWORD_DEFAULT);
        refuser($pdo, $email);
    }
    if (!password_verify($motDePasse, $compte['mot_de_passe_hash'])) {
        refuser($pdo, $email);
    }
    // Vérifié après le mot de passe : seul le propriétaire du compte apprend qu'il est désactivé.
    if (!(int) $compte['actif']) {
        repondreJson(403, ['erreur' => "Ce compte est désactivé."]);
    }

    $id = (int) $compte['id'];
    $pdo->prepare('UPDATE users SET derniere_connexion = NOW() WHERE id = :id')->execute([':id' => $id]);
    $pdo->prepare('DELETE FROM tentatives_connexion WHERE email = :email')->execute([':email' => $email]);

    ouvrirSessionUtilisateur($id);

    repondreJson(200, ['ok' => true, 'utilisateur' => [
        'id' => $id,
        'prenom' => $compte['prenom'],
        'nom' => $compte['nom'],
        'email' => $email,
        'classe' => $compte['classe'],
        'role' => $compte['role'],
    ]]);
} catch (Throwable $e) {
    error_log('connexion : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
