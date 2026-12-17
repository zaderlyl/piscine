<?php
declare(strict_types=1);

// « Se connecter avec Moodle » : configuration, échange du code et compte Piscine correspondant.
// Le plugin côté Moodle est dans moodle/local_piscine. Utilisé par moodle-connexion.php et moodle-retour.php.

require_once __DIR__ . '/bdd.php';
require_once __DIR__ . '/classes.php';
require_once __DIR__ . '/outils.php';

// La connexion par mot de passe (et l'inscription) se coupe avec « 'mot_de_passe' => false ».
// Sans connexion Moodle configurée, elle reste active : personne ne pourrait plus entrer.
function motDePasseActif(): bool
{
    try {
        return (chargerConfig()['mot_de_passe'] ?? true) !== false || configMoodle() === null;
    } catch (Throwable $e) {
        return true; // configuration absente : le script échouera de lui-même, avec son message
    }
}

function refuserSiMotDePasseCoupe(): void
{
    if (!motDePasseActif()) {
        repondreJson(403, ['erreur' => "Ici, on se connecte avec Moodle."]);
    }
}

function compteVientDeMoodle(PDO $pdo, int $id): bool
{
    try {
        $requete = $pdo->prepare('SELECT moodle_id FROM users WHERE id = ?');
        $requete->execute([$id]);
        return $requete->fetchColumn() > 0;
    } catch (PDOException $e) {
        return false; // migration 010 pas encore passée
    }
}

// Arrête le script pour ce que Moodle gère à la place de Piscine (identité, mot de passe, suppression).
function refuserSiCompteMoodle(PDO $pdo, int $id): void
{
    if (compteVientDeMoodle($pdo, $id)) {
        $message = "Ton compte vient de Moodle : ceci ne se fait pas depuis Piscine.";
        repondreJson(403, ['erreur' => $message, 'erreurs' => ['mot_de_passe' => $message]]);
    }
}

// { url, url_serveur, secret }, ou null si la connexion Moodle n'est pas configurée.
// « url_serveur » ne sert que si le serveur de Piscine joint Moodle par une autre adresse que le navigateur.
function configMoodle(): ?array
{
    $moodle = chargerConfig()['moodle'] ?? [];
    $url = rtrim((string) ($moodle['url'] ?? ''), '/');
    $secret = (string) ($moodle['secret'] ?? '');
    if ($url === '' || strlen($secret) < 32) {
        return null;
    }
    $serveur = rtrim((string) ($moodle['url_serveur'] ?? $url), '/');
    // La réponse de Moodle dit qui se connecte : hors de ce poste, elle doit arriver en HTTPS.
    foreach ([$url, $serveur] as $adresse) {
        if (!preg_match('#^(https://|http://(localhost|127\.0\.0\.1)(:\d+)?(/|$))#i', $adresse)) {
            return null;
        }
    }
    return ['url' => $url, 'url_serveur' => $serveur, 'secret' => $secret];
}

// Échange le code reçu contre l'identité. null si Moodle refuse, ne répond pas ou répond autre chose.
function identiteMoodle(array $config, string $code): ?array
{
    $contexte = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => 'Content-Type: application/x-www-form-urlencoded',
        'content' => http_build_query(['code' => $code, 'signature' => hash_hmac('sha256', $code, $config['secret'])], '', '&'),
        'timeout' => 10,
        'follow_location' => 0,
        'ignore_errors' => true,
    ]]);
    $reponse = @file_get_contents($config['url_serveur'] . '/local/piscine/token.php', false, $contexte);
    $identite = $reponse === false ? null : json_decode($reponse, true);
    $valide = is_array($identite)
        && is_int($identite['id'] ?? null) && $identite['id'] > 0
        && is_string($identite['prenom'] ?? null) && is_string($identite['nom'] ?? null)
        && is_string($identite['email'] ?? null) && filter_var($identite['email'], FILTER_VALIDATE_EMAIL)
        && strlen($identite['email']) <= 255
        && in_array($identite['role'] ?? null, ['eleve', 'prof', 'admin'], true)
        && is_array($identite['cohortes'] ?? null);
    return $valide ? $identite : null;
}

// Les 100 premiers caractères : la taille des colonnes « prenom » et « nom ».
function couperNom(string $texte): string
{
    return preg_match('/^.{0,100}/us', trim($texte), $debut) ? $debut[0] : '';
}

// Un mot de passe que personne ne connaît : ce compte ne se connecte que par Moodle.
function motDePasseInutilisable(): string
{
    return password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
}

// L'id du compte Piscine de cette personne, créé ou mis à jour. null : connexion à refuser
// (compte désactivé, ou e-mail déjà pris par un compte qu'on ne rattache pas tout seul).
function compteDepuisMoodle(PDO $pdo, array $identite): ?int
{
    $email = strtolower(trim($identite['email']));
    $role = $identite['role'];
    // La première cohorte qui porte le nom d'un groupe de TP donne la classe.
    $classes = array_values(array_filter($identite['cohortes'], 'classeValide'));
    $classe = $role === 'eleve' ? ($classes[0] ?? null) : null;

    $parMoodle = $pdo->prepare('SELECT id, role, classe, actif, email FROM users WHERE moodle_id = ?');
    $parMoodle->execute([$identite['id']]);
    $compte = $parMoodle->fetch();
    $parEmail = $pdo->prepare('SELECT id, role, classe, actif, moodle_id FROM users WHERE email = ?');
    $parEmail->execute([$email]);
    $memeEmail = $parEmail->fetch();

    if (!$compte && !$memeEmail) {
        $pdo->prepare(
            'INSERT INTO users (moodle_id, email, prenom, nom, classe, role, mot_de_passe_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([$identite['id'], $email, couperNom($identite['prenom']), couperNom($identite['nom']),
            $classe, $role, motDePasseInutilisable()]);
        return (int) $pdo->lastInsertId();
    }

    if (!$compte) {
        // Premier passage par Moodle avec un compte Piscine existant : seul un compte élève est rattaché.
        if ($memeEmail['moodle_id'] !== null || $memeEmail['role'] !== 'eleve' || !(int) $memeEmail['actif']) {
            return null;
        }
        // L'ancien mot de passe et l'ancien code sont annulés : sans preuve que l'e-mail appartenait à
        // la personne qui a créé ce compte, elle ne doit pas pouvoir continuer à y entrer.
        $pdo->prepare('UPDATE users SET moodle_id = ?, mot_de_passe_hash = ?, code_recuperation_hash = NULL WHERE id = ?')
            ->execute([$identite['id'], motDePasseInutilisable(), $memeEmail['id']]);
        $compte = $memeEmail + ['email' => $email];
    }

    if (!(int) $compte['actif']) {
        return null;
    }
    // L'e-mail suit celui de Moodle, sauf s'il appartient à un autre compte.
    $nouvelEmail = !$memeEmail || (int) $memeEmail['id'] === (int) $compte['id'] ? $email : $compte['email'];
    // Sans cohorte reconnue, un élève garde la classe qu'il avait choisie.
    if ($role === 'eleve' && $classe === null) {
        $classe = $compte['classe'];
    }
    $pdo->prepare('UPDATE users SET email = ?, prenom = ?, nom = ?, classe = ?, role = ? WHERE id = ?')
        ->execute([$nouvelEmail, couperNom($identite['prenom']), couperNom($identite['nom']), $classe, $role, $compte['id']]);
    return (int) $compte['id'];
}
