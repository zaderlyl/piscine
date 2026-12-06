-- Migration 007 : la salle d'une session de cours (« A102 »), choisie par l'admin à l'ouverture.
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « SQL » ou « Importer ».
-- À passer AVANT de mettre en ligne api/seance.php et api/seances.php, sinon plus aucune session ne s'ouvre.
-- Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.

ALTER TABLE seances
    ADD COLUMN salle VARCHAR(20) NULL DEFAULT NULL AFTER code;
