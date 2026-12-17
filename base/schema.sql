-- Base de données de Piscine (comptes et progression).
-- Création locale : mysql -u root -p < base/schema.sql
-- Sur le serveur de l'IUT la base existe déjà : importer le script depuis phpMyAdmin
-- en ignorant les deux premières instructions (CREATE DATABASE et USE).

CREATE DATABASE IF NOT EXISTS piscine
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE piscine;

-- Un compte élève, prof ou admin. Les rôles prof et admin sont donnés à la main en base.
CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    -- Identifiant Moodle d'un compte relié ; NULL : compte sans Moodle
    moodle_id INT UNSIGNED NULL DEFAULT NULL,
    email VARCHAR(255) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    nom VARCHAR(100) NOT NULL,
    -- Promo et groupe de TP (« MMI2-B1 ») ; NULL : prof, ou compte créé avant cet ajout
    classe VARCHAR(10) NULL DEFAULT NULL,
    -- Pseudo GitHub saisi à la main, facultatif, non vérifié (39 caractères au maximum, comme GitHub)
    github VARCHAR(39) NULL DEFAULT NULL,
    mot_de_passe_hash VARCHAR(255) NOT NULL,
    -- NULL : le compte n'a pas encore de code de récupération
    code_recuperation_hash CHAR(64) NULL DEFAULT NULL,
    role ENUM('eleve', 'prof', 'admin') NOT NULL DEFAULT 'eleve',
    actif TINYINT(1) NOT NULL DEFAULT 1,
    cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    derniere_connexion DATETIME NULL DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_users_email (email),
    UNIQUE KEY uniq_users_moodle (moodle_id)
) ENGINE=InnoDB;

-- Les exos réussis par chaque élève (exo = identifiant comme « html/vanilla/04 »).
CREATE TABLE IF NOT EXISTS progression (
    user_id INT UNSIGNED NOT NULL,
    exo VARCHAR(100) NOT NULL,
    reussi TINYINT(1) NOT NULL DEFAULT 1,
    date_reussite DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, exo),
    CONSTRAINT fk_progression_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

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

-- Les codes de récupération refusés, comptés à part des connexions échouées.
CREATE TABLE IF NOT EXISTS tentatives_recuperation (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    ip VARCHAR(45) NOT NULL,
    date_tentative DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_recuperation_email_date (email, date_tentative)
) ENGINE=InnoDB;

-- Échanges PTP (voir prototypes/ptp/CONCEPTION.md). Toutes les heures du PTP sont données par le
-- serveur, en millisecondes depuis 1970 : elles ne dépendent ni du fuseau ni de l'heure des PC.

-- L'état PTP de chaque élève : une ligne créée à sa première page d'exo.
CREATE TABLE IF NOT EXISTS ptp_eleves (
    user_id INT UNSIGNED NOT NULL,
    etat ENUM('libre', 'en_recherche', 'reserve', 'en_echange') NOT NULL DEFAULT 'libre',
    echange_id INT UNSIGNED NULL DEFAULT NULL,
    dernier_signal BIGINT UNSIGNED NOT NULL DEFAULT 0,
    presence_depuis BIGINT UNSIGNED NOT NULL DEFAULT 0,
    -- Exos validés depuis le dernier échange, et échange en attente du prochain exo éligible
    depuis_ptp SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    declenche TINYINT(1) NOT NULL DEFAULT 0,
    -- L'exo dont l'échange doit encore avoir lieu (la suite est bloquée)
    exo_en_attente VARCHAR(100) NULL DEFAULT NULL,
    -- L'exo à refaire après un avis qui n'est pas positif
    a_refaire VARCHAR(100) NULL DEFAULT NULL,
    message VARCHAR(255) NOT NULL DEFAULT '',
    PRIMARY KEY (user_id),
    CONSTRAINT fk_ptp_eleves_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- Les exos déjà comptés par le PTP : un exo ne compte qu'une fois par élève.
CREATE TABLE IF NOT EXISTS ptp_validations (
    user_id INT UNSIGNED NOT NULL,
    exo VARCHAR(100) NOT NULL,
    valide_le BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id, exo),
    CONSTRAINT fk_ptp_validations_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- Un échange entre un élève et son correcteur. Un compte supprimé laisse la ligne sans son
-- identifiant, pour ne pas effacer l'historique de l'autre élève.
CREATE TABLE IF NOT EXISTS ptp_echanges (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    eleve_id INT UNSIGNED NULL,
    correcteur_id INT UNSIGNED NULL DEFAULT NULL,
    exo VARCHAR(100) NOT NULL,
    -- Copie du code de l'élève au moment de l'échange, lue par le correcteur (JSON)
    copie MEDIUMTEXT NULL,
    etat ENUM('recherche', 'verification', 'confirme', 'en_cours', 'appel_prof',
              'termine', 'reporte', 'perdu', 'annule', 'expire', 'clos_par_prof') NOT NULL DEFAULT 'recherche',
    code CHAR(6) NULL DEFAULT NULL,
    code_expire BIGINT UNSIGNED NULL DEFAULT NULL,
    essais TINYINT UNSIGNED NOT NULL DEFAULT 0,
    -- Les correcteurs déjà tirés sans réponse (liste JSON d'identifiants)
    tentatives TEXT NULL,
    deadline BIGINT UNSIGNED NULL DEFAULT NULL,
    recherche_deadline BIGINT UNSIGNED NOT NULL,
    cree_le BIGINT UNSIGNED NOT NULL,
    termine_le BIGINT UNSIGNED NULL DEFAULT NULL,
    verdict ENUM('bon', 'erreur', 'doute') NULL DEFAULT NULL,
    commentaire TEXT NULL,
    PRIMARY KEY (id),
    KEY idx_ptp_echanges_etat (etat),
    KEY idx_ptp_echanges_eleve (eleve_id, cree_le),
    KEY idx_ptp_echanges_correcteur (correcteur_id, termine_le),
    CONSTRAINT fk_ptp_echanges_eleve
        FOREIGN KEY (eleve_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_ptp_echanges_correcteur
        FOREIGN KEY (correcteur_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB;

-- Chaque tirage : candidats, scores et élu. Sert à régler le pilote et à vérifier l'équité.
CREATE TABLE IF NOT EXISTS ptp_tirages (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    echange_id INT UNSIGNED NOT NULL,
    correcteur_id INT UNSIGNED NULL DEFAULT NULL,
    scores TEXT NOT NULL,
    tire_le BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (id),
    KEY idx_ptp_tirages_echange (echange_id),
    CONSTRAINT fk_ptp_tirages_echange
        FOREIGN KEY (echange_id) REFERENCES ptp_echanges (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_ptp_tirages_correcteur
        FOREIGN KEY (correcteur_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB;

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

-- Une session de cours. « fermee_le » NULL : elle est ouverte. Plusieurs sessions peuvent être ouvertes en même
-- temps : une par prof (« ouverte_par »). Le tirage du PTP puise dans toutes les sessions ouvertes.
CREATE TABLE IF NOT EXISTS seances (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code CHAR(6) NOT NULL,
    salle VARCHAR(20) NULL DEFAULT NULL,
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
