-- Migration 002 : le code de récupération du mot de passe (#82).
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « Importer ».
-- À faire AVANT d'envoyer les nouveaux fichiers de l'API.
-- Lancée une deuxième fois, elle s'arrête sur l'erreur « Duplicate column name » : sans danger.

-- Les codes de récupération refusés, comptés à part des connexions échouées.
CREATE TABLE IF NOT EXISTS tentatives_recuperation (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    ip VARCHAR(45) NOT NULL,
    date_tentative DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_recuperation_email_date (email, date_tentative)
) ENGINE=InnoDB;

-- Le hachage du code de récupération. NULL : le compte n'a pas encore de code.
ALTER TABLE users ADD COLUMN code_recuperation_hash CHAR(64) NULL DEFAULT NULL AFTER mot_de_passe_hash;
