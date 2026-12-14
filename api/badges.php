<?php
declare(strict_types=1);

// Les badges du compte connecté (catalogue et règles : badges-logique.php).
// Requête : GET.
// Réponses : 200 { utilisateur, badges: [{ id, nom, famille, module, condition, obtenu, secret }] },
//            401 personne n'est connecté, 405 mauvaise méthode, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/badges-logique.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise GET."]);
}

// [identifiant => type] pour tous les exos du catalogue
function badgesCatalogueExos(): array
{
    $racine = __DIR__ . '/../exos/';
    $ids = json_decode((string) file_get_contents($racine . 'index.json'), true);
    $exos = [];
    foreach (is_array($ids) ? $ids : [] as $id) {
        $chemin = $racine . $id . '.md';
        $entete = is_file($chemin)
            && preg_match('/\A---\R(.*?)\R---/s', (string) file_get_contents($chemin), $m) ? $m[1] : '';
        $exos[$id] = preg_match('/^type:[ \t]*([a-z]+)/m', $entete, $t) ? $t[1] : 'classique';
    }
    return $exos;
}

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $moi = (int) $compte['id'];
    session_write_close();

    $requete = $pdo->prepare(
        'SELECT exo, UNIX_TIMESTAMP(date_reussite) AS instant FROM progression WHERE user_id = ? AND reussi = 1'
    );
    $requete->execute([$moi]);
    $reussis = [];
    foreach ($requete as $ligne) {
        $reussis[$ligne['exo']] = (int) $ligne['instant'];
    }

    // Une séance compte si un exo y a été réussi, entre l'entrée et la fermeture
    $requete = $pdo->prepare(
        'SELECT COUNT(*) FROM seance_participants i JOIN seances s ON s.id = i.seance_id
         WHERE i.user_id = ? AND EXISTS (SELECT 1 FROM progression g
             WHERE g.user_id = i.user_id AND g.reussi = 1
               AND g.date_reussite >= i.rejointe_le AND g.date_reussite <= COALESCE(s.fermee_le, NOW()))'
    );
    $requete->execute([$moi]);
    $seances = (int) $requete->fetchColumn();

    $requete = $pdo->prepare('SELECT COUNT(*) FROM ptp_entrainement WHERE user_id = ?');
    $requete->execute([$moi]);
    $entrainements = (int) $requete->fetchColumn();

    // Sans la colonne « utile » (migration 009 pas passée), les autres badges marchent quand même
    $lire = function (string $utile) use ($pdo, $moi): PDOStatement {
        $requete = $pdo->prepare(
            "SELECT eleve_id, correcteur_id, verdict, termine_le, $utile AS utile FROM ptp_echanges
             WHERE etat = 'termine' AND (eleve_id = ? OR correcteur_id = ?)"
        );
        $requete->execute([$moi, $moi]);
        return $requete;
    };
    try {
        $requete = $lire('utile');
    } catch (PDOException $e) {
        $requete = $lire('NULL');
    }
    $echanges = [];
    foreach ($requete as $ligne) {
        $corrige = (int) $ligne['eleve_id'] === $moi;
        $autre = $ligne[$corrige ? 'correcteur_id' : 'eleve_id'];
        $echanges[] = [
            'role' => $corrige ? 'eleve' : 'correcteur', 'verdict' => $ligne['verdict'],
            'fin' => (int) $ligne['termine_le'], 'autre' => $autre === null ? null : (int) $autre,
            'utile' => $ligne['utile'] === null ? null : (int) $ligne['utile'],
        ];
    }

    repondreJson(200, ['utilisateur' => $moi, 'badges' => badgesCalculer([
        'exos' => badgesCatalogueExos(), 'reussis' => $reussis, 'seances' => $seances,
        'entrainements' => $entrainements, 'echanges' => $echanges,
    ])]);
} catch (Throwable $e) {
    error_log('badges : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
