<?php
// Réglages du plugin : Administration du site > Plugins > Plugins locaux > Piscine. Licence GNU GPL v3 ou ultérieure.
defined('MOODLE_INTERNAL') || die();

if ($hassiteconfig) {
    $page = new admin_settingpage('local_piscine', get_string('pluginname', 'local_piscine'));

    $page->add(new admin_setting_configtext('local_piscine/url',
        get_string('url', 'local_piscine'), get_string('url_desc', 'local_piscine'), '', PARAM_URL));

    // Partagée avec le serveur de Piscine, pour l'échange du code de connexion. Jamais envoyée au navigateur.
    $page->add(new admin_setting_configpasswordunmask('local_piscine/secret',
        get_string('secret', 'local_piscine'), get_string('secret_desc', 'local_piscine'), ''));

    // Le cours dont les inscrits peuvent entrer : ses enseignants sont « profs », les autres « élèves ».
    $page->add(new admin_setting_configtext('local_piscine/course',
        get_string('course', 'local_piscine'), get_string('course_desc', 'local_piscine'), 'piscine', PARAM_TEXT));

    $ADMIN->add('localplugins', $page);
}
