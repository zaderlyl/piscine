<?php
declare(strict_types=1);

// Progression du compte connecté.
// Requête : GET
// Réponses : 200 { progression: { "html/vanilla/04": { reussi, date } } }, 401 personne
//            n'est connecté, 405 mauvaise méthode, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise GET."]);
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

    // (object) : sans réussite, la réponse doit être {} et non [].
    repondreJson(200, ['progression' => (object) lireProgression($pdo, $compte['id'])]);
} catch (Throwable $e) {
    error_log('progression : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
