-- « Se connecter avec Moodle » : l'identifiant Moodle de chaque compte relié (NULL : compte sans Moodle).
ALTER TABLE users
    ADD COLUMN moodle_id INT UNSIGNED NULL DEFAULT NULL AFTER id,
    ADD UNIQUE KEY uniq_users_moodle (moodle_id);
