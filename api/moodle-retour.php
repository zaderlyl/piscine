<?php
declare(strict_types=1);

// Retour de Moodle : GET ?code=…&state=… . Ouvre la session puis renvoie à l'accueil, avec
// « ?moodle=ok », « ?moodle=refus » (compte à voir avec un prof) ou « ?moodle=erreur ».

require_once __DIR__ . '/session.php';
require_once __DIR__ . '/moodle.php';

header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

function revenir(string $resultat, ?string $exo = null): void
{
    header('Location: ../index.html?' . http_build_query(['moodle' => $resultat] + ($exo ? ['exo' => $exo] : []), '', '&'));
    exit;
}

try {
    demarrerSession();
    $demande = $_SESSION['moodle'] ?? null;
    unset($_SESSION['moodle']); // le « state » ne sert qu'une fois
    $state = is_string($_GET['state'] ?? null) ? $_GET['state'] : '';
    $code = is_string($_GET['code'] ?? null) ? $_GET['code'] : '';
    $config = configMoodle();
    // Sans le bon « state », la demande ne vient pas de ce navigateur : on n'échange rien.
    if ($config === null || !$demande || !hash_equals($demande['state'], $state) || !preg_match('/^[0-9a-f]{64}$/D', $code)) {
        revenir('erreur');
    }
    $identite = identiteMoodle($config, $code);
    if ($identite === null) {
        revenir('erreur');
    }
    $pdo = connecterBase();
    $id = compteDepuisMoodle($pdo, $identite);
    if ($id === null) {
        revenir('refus');
    }
    $pdo->prepare('UPDATE users SET derniere_connexion = NOW() WHERE id = ?')->execute([$id]);
    ouvrirSessionUtilisateur($id, true);
    revenir('ok', $demande['exo']);
} catch (Throwable $e) {
    error_log('moodle-retour : ' . $e->getMessage());
    revenir('erreur');
}
