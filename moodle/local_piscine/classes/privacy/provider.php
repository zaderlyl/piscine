<?php
// RGPD : des codes de connexion d'une minute dans Moodle, et l'envoi de données à Piscine.
// Licence GNU GPL v3 ou ultérieure.
namespace local_piscine\privacy;

use core_privacy\local\metadata\collection;
use core_privacy\local\request\approved_contextlist;
use core_privacy\local\request\approved_userlist;
use core_privacy\local\request\contextlist;
use core_privacy\local\request\transform;
use core_privacy\local\request\userlist;
use core_privacy\local\request\writer;

defined('MOODLE_INTERNAL') || die();

class provider implements \core_privacy\local\metadata\provider,
        \core_privacy\local\request\plugin\provider,
        \core_privacy\local\request\core_userlist_provider {

    public static function get_metadata(collection $collection): collection {
        $champs = [];
        foreach (['userid', 'fullname', 'email', 'role', 'cohorts'] as $champ) {
            $champs[$champ] = "privacy:metadata:piscine:$champ";
        }
        $collection->add_external_location_link('piscine', $champs, 'privacy:metadata:piscine');
        $collection->add_database_table('local_piscine_codes', [
            'userid' => 'privacy:metadata:piscine:userid',
            'timecreated' => 'privacy:metadata:codes:timecreated',
        ], 'privacy:metadata:codes');
        return $collection;
    }

    public static function get_contexts_for_userid(int $userid): contextlist {
        $liste = new contextlist();
        $liste->add_from_sql("SELECT ctx.id FROM {context} ctx
            WHERE ctx.contextlevel = :niveau
              AND EXISTS (SELECT 1 FROM {local_piscine_codes} c WHERE c.userid = :userid)",
            ['niveau' => CONTEXT_SYSTEM, 'userid' => $userid]);
        return $liste;
    }

    public static function get_users_in_context(userlist $userlist) {
        if ($userlist->get_context()->contextlevel == CONTEXT_SYSTEM) {
            $userlist->add_from_sql('userid', 'SELECT userid FROM {local_piscine_codes}', []);
        }
    }

    public static function export_user_data(approved_contextlist $contextlist) {
        global $DB;
        $userid = $contextlist->get_user()->id;
        foreach ($contextlist->get_contexts() as $contexte) {
            if ($contexte->contextlevel != CONTEXT_SYSTEM) {
                continue;
            }
            $dates = [];
            foreach ($DB->get_records('local_piscine_codes', ['userid' => $userid]) as $ligne) {
                $dates[] = transform::datetime($ligne->timecreated);
            }
            writer::with_context($contexte)->export_data([get_string('pluginname', 'local_piscine')],
                (object) ['codes' => $dates]);
        }
    }

    public static function delete_data_for_all_users_in_context(\context $context) {
        global $DB;
        if ($context->contextlevel == CONTEXT_SYSTEM) {
            $DB->delete_records('local_piscine_codes');
        }
    }

    public static function delete_data_for_user(approved_contextlist $contextlist) {
        global $DB;
        $DB->delete_records('local_piscine_codes', ['userid' => $contextlist->get_user()->id]);
    }

    public static function delete_data_for_users(approved_userlist $userlist) {
        global $DB;
        if ($userlist->get_context()->contextlevel == CONTEXT_SYSTEM) {
            foreach ($userlist->get_userids() as $userid) {
                $DB->delete_records('local_piscine_codes', ['userid' => $userid]);
            }
        }
    }
}
