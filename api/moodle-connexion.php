<?php
declare(strict_types=1);

// Départ de « Se connecter avec Moodle ».
// Requête : GET ?etat            → 200 { actif, motDePasse } : quelles connexions proposer ?
//           GET [?exo=…]         → redirige vers Moodle, avec un « state » à usage unique.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/moodle.php';

header('Cache-Control: no-store');

try {
    $config = configMoodle();
    if (isset($_GET['etat'])) {
        repondreJson(200, ['actif' => $config !== null, 'motDePasse' => motDePasseActif()]);
    }
    if ($config === null) {
        header('Location: ../index.html?moodle=erreur');
        exit;
    }
    demarrerSession();
    $exo = is_string($_GET['exo'] ?? null) && preg_match('#^[a-z0-9_-]+(/[a-z0-9_-]+)+$#iD', $_GET['exo']) ? $_GET['exo'] : null;
    $_SESSION['moodle'] = ['state' => bin2hex(random_bytes(32)), 'exo' => $exo];
    header('Location: ' . $config['url'] . '/local/piscine/authorize.php?state=' . $_SESSION['moodle']['state']);
} catch (Throwable $e) {
    error_log('moodle-connexion : ' . $e->getMessage());
    header('Location: ../index.html?moodle=erreur');
}
