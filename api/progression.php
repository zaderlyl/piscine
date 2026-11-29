<?php
declare(strict_types=1);

// Progression du compte connecté.
// Requêtes : GET, pour la lire
//            POST avec un corps JSON { progression: { "html/vanilla/04": { reussi: true, date } } },
//            pour enregistrer une ou plusieurs réussites (même forme que la réponse du GET).
//            Champ facultatif « utilisateur » : le compte auquel la liste est destinée.
// Réponses : 200 { utilisateur, progression } (le POST ajoute « ok » et « ignorees »), 400 liste
//            absente ou trop longue, 401 personne n'est connecté, 405 mauvaise méthode,
//            409 liste destinée à un autre compte, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';

const EXOS_MAX_PAR_ENVOI = 500;
// Identifiant d'exo, par exemple « html/vanilla/04 » (même règle que src/progression.js).
const FORMAT_ID_EXO = '#^[a-z0-9_-]+(/[a-z0-9_-]+)+$#iD';
const LONGUEUR_MAX_ID_EXO = 100;    // taille de la colonne progression.exo
const DATE_LA_PLUS_ANCIENNE = 1577836800;    // 1er janvier 2020 : avant, la date est forcément fausse

$methode = $_SERVER['REQUEST_METHOD'] ?? '';
if ($methode !== 'GET' && $methode !== 'POST') {
    header('Allow: GET, POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise GET ou POST."]);
}

// La date envoyée par le navigateur (« 2026-11-29T12:00:00.000Z ») en secondes depuis 1970,
// ou null si elle est absente, illisible, impossible ou dans le futur.
function lireDateNavigateur($date): ?int
{
    $format = '/^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,9})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/D';
    if (!is_string($date) || !preg_match($format, $date, $morceaux)) {
        return null;
    }
    // Refuse les jours qui n'existent pas (30 février), que PHP décalerait sans rien dire.
    if (!checkdate((int) $morceaux[2], (int) $morceaux[3], (int) $morceaux[1])) {
        return null;
    }
    $instant = (new DateTimeImmutable($date))->getTimestamp();
    return $instant >= DATE_LA_PLUS_ANCIENNE && $instant <= time() ? $instant : null;
}

// Enregistre les réussites envoyées et renvoie le nombre de lignes ignorées (mal formées).
function enregistrerProgression(PDO $pdo, int $id, array $envoi): int
{
    // Un exo déjà réussi garde sa première date. L'ordre compte : la date est calculée
    // avant que « reussi » soit modifié. Sans date valide, c'est l'heure de la base.
    $requete = $pdo->prepare(
        'INSERT INTO progression (user_id, exo, reussi, date_reussite)
         VALUES (:id, :exo, 1, COALESCE(FROM_UNIXTIME(:instant), NOW()))
         ON DUPLICATE KEY UPDATE
             date_reussite = IF(reussi = 1, date_reussite, COALESCE(FROM_UNIXTIME(:instant_bis), NOW())),
             reussi = 1'
    );

    $ignorees = 0;
    // Tout ou rien : une panne au milieu ne laisse pas la liste à moitié enregistrée.
    $pdo->beginTransaction();
    foreach ($envoi as $exo => $info) {
        if (
            !is_string($exo) || strlen($exo) > LONGUEUR_MAX_ID_EXO || !preg_match(FORMAT_ID_EXO, $exo)
            || !is_array($info) || ($info['reussi'] ?? null) !== true
        ) {
            $ignorees++;
            continue;
        }
        $instant = lireDateNavigateur($info['date'] ?? null);
        $requete->execute([':id' => $id, ':exo' => $exo, ':instant' => $instant, ':instant_bis' => $instant]);
    }
    $pdo->commit();
    return $ignorees;
}

// Même forme que la progression gardée par le navigateur (src/progression.js).
function lireProgression(PDO $pdo, int $id): array
{
    // UNIX_TIMESTAMP : la date ne dépend pas du fuseau horaire de PHP.
    $requete = $pdo->prepare(
        'SELECT exo, UNIX_TIMESTAMP(date_reussite) AS instant
         FROM progression WHERE user_id = :id AND reussi = 1 ORDER BY exo'
    );
    $requete->execute([':id' => $id]);

    $progression = [];
    foreach ($requete as $ligne) {
        $progression[$ligne['exo']] = [
            'reussi' => true,
            'date' => gmdate('Y-m-d\TH:i:s\Z', (int) $ligne['instant']),
        ];
    }
    return $progression;
}

try {
    header('Cache-Control: no-store');

    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }

    $reponse = [];
    if ($methode === 'POST') {
        $corps = lireCorpsJson();
        // Poste partagé : si la session a changé de compte entre-temps, on n'enregistre rien.
        if (array_key_exists('utilisateur', $corps) && $corps['utilisateur'] !== (int) $compte['id']) {
            repondreJson(409, ['erreur' => "Cette progression est destinée à un autre compte."]);
        }
        $envoi = $corps['progression'] ?? null;
        if (!is_array($envoi)) {
            repondreJson(400, ['erreur' => "Il manque la liste « progression »."]);
        }
        if (count($envoi) > EXOS_MAX_PAR_ENVOI) {
            repondreJson(400, ['erreur' => "Trop d'exos en un envoi (" . EXOS_MAX_PAR_ENVOI . " maximum)."]);
        }
        $reponse = ['ok' => true, 'ignorees' => enregistrerProgression($pdo, $compte['id'], $envoi)];
    }

    // L'identifiant dit au navigateur à qui est cette progression.
    $reponse['utilisateur'] = (int) $compte['id'];
    // (object) : sans réussite, la réponse doit être {} et non [].
    $reponse['progression'] = (object) lireProgression($pdo, $compte['id']);
    repondreJson(200, $reponse);
} catch (Throwable $e) {
    error_log('progression : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
