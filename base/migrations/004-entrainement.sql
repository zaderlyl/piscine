-- Migration 004 : les réussites de la partie « Entraînement ».
-- Seulement pour une base créée avant cet ajout (une base neuve l'a déjà via base/schema.sql).
-- Sur le serveur de l'IUT : phpMyAdmin, choisir sa base, onglet « SQL » ou « Importer ».
-- À passer AVANT de mettre en ligne les fichiers de l'API. Sans danger si on la lance deux fois.

-- Les exos « non validés » après un échange, puis réussis dans « Entraînement » (sans effet sur le
-- parcours principal). La liste des exos non validés se lit dans ptp_echanges.
CREATE TABLE IF NOT EXISTS ptp_entrainement (
    user_id INT UNSIGNED NOT NULL,
    exo VARCHAR(100) NOT NULL,
    reussi_le BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id, exo),
    CONSTRAINT fk_ptp_entrainement_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB;
