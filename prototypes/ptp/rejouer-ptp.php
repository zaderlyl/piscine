<?php
declare(strict_types=1);

// Outil des tests (ptp-php.test.mjs) : rejoue une suite d'actions avec api/ptp-logique.php.
// Entrée (JSON sur l'entrée standard) : { etat, tirages: [nombres aléatoires], actions: [[nom, ...]],
// sansARefaire } ; « sansARefaire » lève ce blocage propre à PHP, pour comparer avec JavaScript.
// Sortie : { etat, retours }. En ligne de commande seulement.

if (PHP_SAPI !== 'cli') {
    exit;
}
require __DIR__ . '/../../api/ptp-logique.php';

$entree = json_decode((string) stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$s = array_replace(ptpNouvelEtat(), $entree['etat']);
$s['config'] = array_replace(PTP_CONFIG, $entree['etat']['config'] ?? []);

$nombres = $entree['tirages'];
$rng = function () use (&$nombres): float {
    if (count($nombres) === 0) {
        throw new RuntimeException('Plus de nombres aléatoires.');
    }
    return (float) array_shift($nombres);
};

$retours = [];
foreach ($entree['actions'] as $action) {
    $nom = array_shift($action);
    $retours[] = match ($nom) {
        'battement' => ptpBattement($s, ...$action),
        'tick' => ptpTick($s, $action[0], $rng),
        'valider' => ptpValiderExo($s, $action[0], $action[1], $rng, ...array_slice($action, 2)),
        'relancer' => ptpRelancer($s, $action[0], $action[1], $rng),
        'annuler' => ptpAnnuler($s, $action[0]),
        'confirmer' => ptpConfirmer($s, $action[0], $action[1], $rng),
        'code' => ptpSaisirCode($s, ...$action),
        'avis' => ptpDonnerAvis($s, ...$action),
        'refait' => ptpExoRefait($s, ...$action),
        'clore' => ptpCloreParProf($s, ...$action),
        'plafond' => ptpPlafondEchanges($s, $action[0]),
        'malus' => ptpMalusPaire($s, ...$action),
    };
    if ($entree['sansARefaire'] ?? false) {
        foreach (array_keys($s['eleves']) as $id) {
            $s['eleves'][$id]['aRefaire'] = null;
        }
    }
}

// Les listes vides restent des objets en JSON, comme en JavaScript.
foreach (['eleves', 'echanges', 'pairesDernier'] as $cle) {
    $s[$cle] = (object) $s[$cle];
}
echo json_encode(['etat' => $s, 'retours' => $retours], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
