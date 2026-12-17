<?php
// Qui est « prof » dans Piscine : réglable comme tout droit Moodle. Licence GNU GPL v3 ou ultérieure.
defined('MOODLE_INTERNAL') || die();

$capabilities = [
    'local/piscine:teach' => [
        'captype' => 'read',
        'contextlevel' => CONTEXT_COURSE,
        'archetypes' => [
            'teacher' => CAP_ALLOW,
            'editingteacher' => CAP_ALLOW,
            'manager' => CAP_ALLOW,
        ],
    ],
];
