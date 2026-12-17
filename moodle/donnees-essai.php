<?php
// Données d'essai : un cours « Piscine », deux cohortes, un prof et deux élèves. Peut être relancé sans doublon.
define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->dirroot . '/user/lib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/cohort/lib.php');
require_once($CFG->libdir . '/enrollib.php');

$motdepasse = getenv('MOODLE_MDP');
if (!$motdepasse) {
    exit("MOODLE_MDP manquant.\n");
}
\core\session\manager::set_user(get_admin());

$cours = $DB->get_record('course', ['shortname' => 'piscine'])
    ?: create_course((object) ['fullname' => 'Piscine', 'shortname' => 'piscine', 'category' => 1, 'enablecompletion' => 1]);

$inscription = enrol_get_plugin('manual');
$instance = $DB->get_record('enrol', ['courseid' => $cours->id, 'enrol' => 'manual'], '*', MUST_EXIST);

// identifiant => [prénom, nom, rôle dans le cours, cohorte]
$comptes = [
    'prof'  => ['Prof', 'Essai', 'editingteacher', null],
    'eleve' => ['Eleve', 'Essai', 'student', 'MMI1-A1'],
    'autre' => ['Autre', 'Essai', 'student', 'MMI2-B1'],
];
foreach ($comptes as $identifiant => [$prenom, $nom, $role, $cohorte]) {
    $compte = $DB->get_record('user', ['username' => $identifiant]);
    $id = $compte ? $compte->id : user_create_user((object) [
        'username' => $identifiant, 'password' => $motdepasse, 'firstname' => $prenom, 'lastname' => $nom,
        'email' => "$identifiant@exemple.fr", 'confirmed' => 1, 'mnethostid' => $CFG->mnet_localhost_id,
    ]);
    $inscription->enrol_user($instance, $id, $DB->get_field('role', 'id', ['shortname' => $role], MUST_EXIST));
    if ($cohorte) {
        $idcohorte = $DB->get_field('cohort', 'id', ['idnumber' => $cohorte])
            ?: cohort_add_cohort((object) ['name' => $cohorte, 'idnumber' => $cohorte,
                'contextid' => context_system::instance()->id]);
        cohort_add_member($idcohorte, $id);
    }
}
echo "Données d'essai prêtes.\n";
