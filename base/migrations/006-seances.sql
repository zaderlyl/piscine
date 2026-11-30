-- Migration 006 : les sessions de cours (« séances » dans le code) et le rôle « admin ».
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « SQL » ou « Importer ».
-- À passer AVANT de mettre en ligne les fichiers de l'API. Sans danger si on la lance deux fois.
-- Le compte admin se choisit ensuite à la main :
--     UPDATE users SET role = 'admin' WHERE email = '...';

ALTER TABLE users
    MODIFY role ENUM('eleve', 'prof', 'admin') NOT NULL DEFAULT 'eleve';

-- Une session de cours. « fermee_le » NULL : elle est ouverte. L'API n'en ouvre qu'une à la fois,
-- mais la table en accepte plusieurs (pour fusionner plus tard les TD, TP et promos dans le PTP).
CREATE TABLE IF NOT EXISTS seances (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code CHAR(6) NOT NULL,
    ouverte_par INT UNSIGNED NULL DEFAULT NULL,
    ouverte_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fermee_le DATETIME NULL DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_seances_fermee (fermee_le),
    CONSTRAINT fk_seances_user
        FOREIGN KEY (ouverte_par) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB;

-- Les comptes entrés dans une session avec son code.
CREATE TABLE IF NOT EXISTS seance_participants (
    seance_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    rejointe_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (seance_id, user_id),
    CONSTRAINT fk_participants_seance
        FOREIGN KEY (seance_id) REFERENCES seances (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_participants_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- Les codes de session refusés, pour limiter les essais.
CREATE TABLE IF NOT EXISTS tentatives_seance (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    date_tentative DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tentatives_seance_date (user_id, date_tentative),
    CONSTRAINT fk_tentatives_seance_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB;
