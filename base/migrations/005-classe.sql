-- Migration 005 : la classe de l'élève (promo et groupe de TP, « MMI2-B1 »).
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « SQL » ou « Importer ».
-- À passer AVANT de mettre en ligne les fichiers de l'API, sinon plus personne ne peut se connecter.
-- Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.

ALTER TABLE users
    ADD COLUMN classe VARCHAR(10) NULL DEFAULT NULL AFTER nom;
