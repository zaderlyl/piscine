-- Migration 001 : ajoute la table des tentatives de connexion (#77).
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « Importer ».
-- Sans danger si on le lance deux fois.

-- Les connexions échouées, pour limiter les essais. Pas de clé étrangère vers users :
-- les essais sur un e-mail inconnu comptent aussi. ip : 45 caractères pour l'IPv6.
CREATE TABLE IF NOT EXISTS tentatives_connexion (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    ip VARCHAR(45) NOT NULL,
    date_tentative DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tentatives_email_date (email, date_tentative)
) ENGINE=InnoDB;
