-- Migration 008 : le pseudo GitHub, facultatif, saisi par l'élève à la main (pas vérifié, ne sert pas à se connecter).
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « SQL » ou « Importer ».
-- À passer AVANT de mettre en ligne api/github.php, sinon seule la section « Pseudo GitHub » de la page Compte
-- ne marche pas (le reste du site n'est pas touché).
-- Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.

ALTER TABLE users
    ADD COLUMN github VARCHAR(39) NULL DEFAULT NULL AFTER classe;
