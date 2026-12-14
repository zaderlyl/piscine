<?php
declare(strict_types=1);

// Outil des tests (src/badges.test.mjs) : calcule les badges des données reçues sur l'entrée standard.
// En ligne de commande seulement.

if (PHP_SAPI !== 'cli') {
    exit;
}
require __DIR__ . '/../api/badges-logique.php';

$d = json_decode((string) stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
echo json_encode(badgesCalculer($d), JSON_UNESCAPED_UNICODE);
