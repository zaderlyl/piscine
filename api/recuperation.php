<?php
declare(strict_types=1);

// Mot de passe oublié : le code de récupération permet d'en choisir un nouveau.
// Requête : POST avec un corps JSON { email, code, mot_de_passe } (mot_de_passe : le nouveau)
// Réponses : 200 connecté { ok, utilisateur, code_recuperation } (le nouveau code, donné ici
//            seulement), 400 champs incorrects, 401 e-mail inconnu ou code incorrect,
//            403 compte désactivé, 405 mauvaise méthode, 429 trop d'essais, 500 erreur du serveur.

require_once __DIR__ . '/moodle.php';
require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/validation-inscription.php';
require_once __DIR__ . '/code-recuperation.php';

// Même règle qu'à la connexion, mais comptée à part : un élève bloqué après avoir cherché son
// mot de passe doit pouvoir se servir de son code.
const ESSAIS_MAX = 5;
const FENETRE_MINUTES = 15;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}
refuserSiMotDePasseCoupe();

$donnees = lireCorpsJson();
$email = is_string($donnees['email'] ?? null) ? strtolower(trim($donnees['email'])) : '';
$code = is_string($donnees['code'] ?? null) ? trim($donnees['code']) : '';
$motDePasse = is_string($donnees['mot_de_passe'] ?? null) ? $donnees['mot_de_passe'] : '';

// Vérifié avant le code : un nouveau mot de passe refusé ne doit pas consommer le code.
$erreurs = [];
if ($email === '' || strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $erreurs['email'] = "Entre une adresse e-mail valide.";
}
if ($code === '') {
    $erreurs['code'] = "Entre ton code de récupération.";
}
$erreurMotDePasse = erreurMotDePasse($motDePasse);
if ($erreurMotDePasse !== null) {
    $erreurs['mot_de_passe'] = $erreurMotDePasse;
}
if ($erreurs) {
    repondreJson(400, ['erreur' => "Certains champs sont incorrects.", 'erreurs' => $erreurs]);
}

// Note l'échec puis répond 401.
function refuser(PDO $pdo, string $email, string $champ, string $message)
{
    $requete = $pdo->prepare('INSERT INTO tentatives_recuperation (email, ip) VALUES (:email, :ip)');
    $requete->execute([':email' => $email, ':ip' => substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45)]);
    repondreJson(401, ['erreur' => $message, 'erreurs' => [$champ => $message]]);
}

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();

    // Un seul essai à la fois par e-mail : les essais simultanés sont tous comptés, et un code
    // ne peut pas servir deux fois. Verrou libéré à la fin du script.
    $requete = $pdo->prepare('SELECT GET_LOCK(:verrou, 5)');
    $requete->execute([':verrou' => 'piscine_rec_' . sha1($email)]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou de récupération indisponible.");
    }

    $pdo->exec('DELETE FROM tentatives_recuperation WHERE date_tentative < NOW() - INTERVAL 1 DAY');

    $requete = $pdo->prepare(
        'SELECT COUNT(*) AS nombre,
                TIMESTAMPDIFF(SECOND, NOW(), MIN(date_tentative) + INTERVAL ' . FENETRE_MINUTES . ' MINUTE) AS attente
         FROM tentatives_recuperation
         WHERE email = :email AND date_tentative > NOW() - INTERVAL ' . FENETRE_MINUTES . ' MINUTE'
    );
    $requete->execute([':email' => $email]);
    $echecs = $requete->fetch();

    if ((int) $echecs['nombre'] >= ESSAIS_MAX) {
        $attente = max(1, (int) $echecs['attente']);
        header('Retry-After: ' . $attente);
        $minutes = (int) ceil($attente / 60);
        repondreJson(429, ['erreur' => "Trop d'essais. Réessaie dans $minutes min."]);
    }

    $requete = $pdo->prepare(
        'SELECT id, prenom, nom, classe, role, actif, code_recuperation_hash FROM users WHERE email = :email'
    );
    $requete->execute([':email' => $email]);
    $compte = $requete->fetch();

    if (!$compte) {
        refuser($pdo, $email, 'email', "Aucun compte avec cet e-mail.");
    }
    // Même message pour un compte sans code : dans les deux cas, c'est au prof d'en créer un.
    if (!hash_equals((string) $compte['code_recuperation_hash'], hacherCodeRecuperation($code))) {
        refuser($pdo, $email, 'code', "Code de récupération incorrect. Si tu l'as perdu, demande à un prof.");
    }
    if (!(int) $compte['actif']) {
        repondreJson(403, ['erreur' => "Ce compte est désactivé."]);
    }

    $id = (int) $compte['id'];
    // Le code utilisé est remplacé en même temps que le mot de passe : il ne sert qu'une fois.
    $nouveauCode = genererCodeRecuperation();
    $pdo->prepare(
        'UPDATE users SET mot_de_passe_hash = :hash, code_recuperation_hash = :hash_code,
                derniere_connexion = NOW() WHERE id = :id'
    )->execute([
        ':hash' => password_hash($motDePasse, PASSWORD_DEFAULT),
        ':hash_code' => hacherCodeRecuperation($nouveauCode),
        ':id' => $id,
    ]);
    // La récupération lève aussi le blocage de la connexion.
    foreach (['tentatives_recuperation', 'tentatives_connexion'] as $table) {
        $pdo->prepare("DELETE FROM $table WHERE email = :email")->execute([':email' => $email]);
    }

    ouvrirSessionUtilisateur($id);

    repondreJson(200, ['ok' => true, 'code_recuperation' => $nouveauCode, 'utilisateur' => [
        'id' => $id,
        'prenom' => $compte['prenom'],
        'nom' => $compte['nom'],
        'email' => $email,
        'classe' => $compte['classe'],
        'role' => $compte['role'],
    ]]);
} catch (Throwable $e) {
    error_log('recuperation : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
