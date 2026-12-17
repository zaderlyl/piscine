<?php
// RGPD : le plugin ne garde rien dans Moodle, mais envoie des données à Piscine. Licence GNU GPL v3 ou ultérieure.
namespace local_piscine\privacy;

use core_privacy\local\metadata\collection;

defined('MOODLE_INTERNAL') || die();

class provider implements \core_privacy\local\metadata\provider {

    public static function get_metadata(collection $collection): collection {
        $champs = [];
        foreach (['userid', 'fullname', 'email', 'role', 'cohorts'] as $champ) {
            $champs[$champ] = "privacy:metadata:piscine:$champ";
        }
        $collection->add_external_location_link('piscine', $champs, 'privacy:metadata:piscine');
        return $collection;
    }
}
