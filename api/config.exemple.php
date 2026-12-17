<?php
// Configuration du serveur de Piscine : modèle à copier.
//
// 1. Copie ce fichier en api/config.local.php (jamais versionné : il est dans le .gitignore).
// 2. Remplace les valeurs ci-dessous par les vraies.
// Ne mets JAMAIS de vrai mot de passe ni de vrai code dans ce fichier d'exemple.

return [
    // Connexion à MySQL
    'base' => [
        'hote' => '127.0.0.1',
        'port' => 3306,
        'nom' => 'piscine',
        'utilisateur' => 'piscine',
        'mot_de_passe' => 'a-remplacer',
    ],

    // Code que l'élève saisit à l'inscription (comptes « eleve » seulement)
    'code_inscription' => 'a-remplacer',

    // Mode test du PTP : true déclenche un échange à chaque exo éligible validé.
    // À laisser à false en dehors des tests.
    'ptp_toujours' => false,

    // false : plus de connexion par mot de passe ni d'inscription (ignoré tant que Moodle n'est pas configuré)
    'mot_de_passe' => true,

    // « Se connecter avec Moodle » : vide = bouton absent. La clé (32 caractères au moins) est la même
    // que dans les réglages du plugin Moodle local_piscine.
    'moodle' => [
        'url' => '',
        'secret' => '',
    ],
];
