<?php
// Connexion à Piscine : codes à usage unique et identité transmise. Licence GNU GPL v3 ou ultérieure.
namespace local_piscine;

defined('MOODLE_INTERNAL') || die();

class connexion {

    /** Durée de vie d'un code, en secondes. */
    const DUREE_CODE = 60;

    /** Longueur minimale de la clé partagée. */
    const LONGUEUR_SECRET = 32;

    /**
     * L'adresse de Piscine réglée, ou null si elle est absente ou non sûre (HTTPS exigé hors de ce poste).
     */
    public static function adresse(): ?string {
        $url = rtrim((string) get_config('local_piscine', 'url'), '/');
        $parties = parse_url($url);
        if (empty($parties['host'])) {
            return null;
        }
        $local = in_array($parties['host'], ['localhost', '127.0.0.1'], true);
        $scheme = $parties['scheme'] ?? '';
        return $scheme === 'https' || ($local && $scheme === 'http') ? $url : null;
    }

    public static function secret(): ?string {
        $secret = (string) get_config('local_piscine', 'secret');
        return strlen($secret) >= self::LONGUEUR_SECRET ? $secret : null;
    }

    /**
     * « admin », « prof », « eleve », ou null si ce compte n'a pas accès à Piscine.
     */
    public static function role(int $userid): ?string {
        global $DB;
        if (is_siteadmin($userid)) {
            return 'admin';
        }
        $nom = (string) get_config('local_piscine', 'course');
        $cours = $nom === '' ? false : $DB->get_record('course', ['shortname' => $nom], 'id');
        if (!$cours) {
            return null;
        }
        $contexte = \context_course::instance($cours->id);
        // Seule une inscription active compte.
        if (!is_enrolled($contexte, $userid, '', true)) {
            return null;
        }
        return has_capability('local/piscine:teach', $contexte, $userid) ? 'prof' : 'eleve';
    }

    /** Crée un code pour ce compte. La base n'en garde que l'empreinte. */
    public static function creer_code(int $userid): string {
        global $DB;
        $DB->delete_records_select('local_piscine_codes', 'timecreated < ?', [time() - self::DUREE_CODE]);
        $code = bin2hex(random_bytes(32));
        $DB->insert_record('local_piscine_codes', (object) [
            'codehash' => hash('sha256', $code), 'userid' => $userid, 'timecreated' => time(),
        ]);
        return $code;
    }

    /** Consomme un code : renvoie le compte une seule fois, sinon null. */
    public static function consommer_code(string $code): ?int {
        global $DB;
        $empreinte = hash('sha256', $code);
        // Le verrou empêche deux demandes simultanées d'utiliser le même code.
        $verrou = \core\lock\lock_config::get_lock_factory('local_piscine')->get_lock($empreinte, 5);
        if (!$verrou) {
            return null;
        }
        try {
            $ligne = $DB->get_record('local_piscine_codes', ['codehash' => $empreinte]);
            if (!$ligne) {
                return null;
            }
            $DB->delete_records('local_piscine_codes', ['id' => $ligne->id]);
            return $ligne->timecreated >= time() - self::DUREE_CODE ? (int) $ligne->userid : null;
        } finally {
            $verrou->release();
        }
    }

    /** Ce que Piscine reçoit, ou null si le compte n'a plus le droit d'entrer. */
    public static function identite(int $userid): ?array {
        global $CFG;
        require_once($CFG->dirroot . '/cohort/lib.php');
        $compte = \core_user::get_user($userid);
        if (!$compte || $compte->deleted || $compte->suspended || isguestuser($compte)) {
            return null;
        }
        $role = self::role($userid);
        if ($role === null) {
            return null;
        }
        $cohortes = [];
        foreach (cohort_get_user_cohorts($userid) as $cohorte) {
            if (trim((string) $cohorte->idnumber) !== '') {
                $cohortes[] = trim($cohorte->idnumber);
            }
        }
        return [
            'id' => (int) $compte->id,
            'prenom' => $compte->firstname,
            'nom' => $compte->lastname,
            'email' => $compte->email,
            'role' => $role,
            'cohortes' => $cohortes,
        ];
    }
}
