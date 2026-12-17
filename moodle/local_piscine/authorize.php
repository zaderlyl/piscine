<?php
// Étape 1 de la connexion : Piscine envoie ici le navigateur avec un « state » ; Moodle identifie la
// personne et la renvoie vers Piscine avec un code à usage unique. Licence GNU GPL v3 ou ultérieure.
require(__DIR__ . '/../../config.php');

use local_piscine\connexion;

$state = required_param('state', PARAM_ALPHANUM);

$PAGE->set_context(context_system::instance());
$PAGE->set_url(new moodle_url('/local/piscine/authorize.php', ['state' => $state]));

require_login(null, false);

if (strlen($state) < 32 || strlen($state) > 128) {
    throw new moodle_exception('requeteinvalide', 'local_piscine');
}
// L'adresse de retour vient des réglages, jamais de la requête.
$adresse = connexion::adresse();
if ($adresse === null || connexion::secret() === null) {
    throw new moodle_exception('pasconfigure', 'local_piscine');
}
if (isguestuser() || connexion::role($USER->id) === null) {
    throw new moodle_exception('pasdacces', 'local_piscine');
}

$code = connexion::creer_code($USER->id);
header('Referrer-Policy: no-referrer');
redirect($adresse . '/api/moodle-retour.php?' . http_build_query(['code' => $code, 'state' => $state], '', '&'));
