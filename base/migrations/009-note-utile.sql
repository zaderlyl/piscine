-- Migration 009 : la note « L'explication t'a aidé ? » que l'élève corrigé donne après un échange.
-- NULL : pas encore notée ; 1 : utile ; 0 : pas utile.
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « SQL » ou « Importer ».
-- À passer AVANT de mettre en ligne api/ptp.php, sinon la note n'est jamais demandée.
-- Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.

ALTER TABLE ptp_echanges
    ADD COLUMN utile TINYINT(1) NULL DEFAULT NULL AFTER commentaire;
