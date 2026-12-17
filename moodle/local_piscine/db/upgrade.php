<?php
// Mises à jour de la base d'une installation existante. Licence GNU GPL v3 ou ultérieure.
defined('MOODLE_INTERNAL') || die();

function xmldb_local_piscine_upgrade($oldversion) {
    global $DB;
    if ($oldversion < 2026121701) {
        if (!$DB->get_manager()->table_exists('local_piscine_codes')) {
            $DB->get_manager()->install_one_table_from_xmldb_file(__DIR__ . '/install.xml', 'local_piscine_codes');
        }
        upgrade_plugin_savepoint(true, 2026121701, 'local', 'piscine');
    }
    return true;
}
