<?php
// Étape 2 : le serveur de Piscine échange le code contre l'identité. POST { code, signature }, où
// signature = HMAC-SHA256 du code avec la clé partagée. La clé ne circule pas. Licence GNU GPL v3 ou ultérieure.
define('NO_MOODLE_COOKIES', true);
define('NO_DEBUG_DISPLAY', true);
require(__DIR__ . '/../../config.php');

use local_piscine\connexion;

function local_piscine_repondre(int $statut, array $corps) {
    http_response_code($statut);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($corps);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    local_piscine_repondre(405, ['erreur' => 'methode']);
}
$code = optional_param('code', '', PARAM_ALPHANUM);
$signature = optional_param('signature', '', PARAM_ALPHANUM);
$secret = connexion::secret();
// La signature est vérifiée avant de toucher au code : sans la clé, on ne peut rien consommer.
if ($secret === null || $code === '' || !hash_equals(hash_hmac('sha256', $code, $secret), $signature)) {
    local_piscine_repondre(401, ['erreur' => 'refuse']);
}
$userid = connexion::consommer_code($code);
$identite = $userid === null ? null : connexion::identite($userid);
if ($identite === null) {
    local_piscine_repondre(401, ['erreur' => 'refuse']);
}
local_piscine_repondre(200, $identite);
