DROP DATABASE IF EXISTS wegather;

-- -----------------------------------------------------
-- Schema wegather
-- -----------------------------------------------------
CREATE DATABASE `wegather` DEFAULT CHARACTER SET utf8 ;
USE `wegather` ;

-- -----------------------------------------------------
-- Table `user`
-- -----------------------------------------------------
CREATE TABLE `user` (
  `user_id` INT NOT NULL AUTO_INCREMENT,
  `user_name` VARCHAR(100) NOT NULL,
  `user_username` VARCHAR(45) NOT NULL,
  `user_mail` VARCHAR(100) NOT NULL,
  `user_password` VARCHAR(100) NOT NULL,
  `user_profile_picture` VARCHAR(255) NOT NULL,
  `user_joining_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `user_reset_token` VARCHAR(255) NULL,
  `user_reset_expires` BIGINT NULL,
  -- Confirmation de l'adresse e-mail : la connexion est refusée tant que
  -- user_is_verified vaut 0. Le jeton est stocké haché (SHA-256).
  `user_is_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `user_verify_token` VARCHAR(64) NULL,
  `user_verify_expires` BIGINT NULL,

  `user_is_admin` TINYINT(1) NOT NULL DEFAULT 0,
  `user_is_superadmin` TINYINT(1) NOT NULL DEFAULT 0,
  `user_is_ban` TINYINT(1) NOT NULL DEFAULT 0,
  -- Formule de l'abonnement : fixe le nombre d'événements créés et de photos
  -- par galerie (src/helper/planLimits.ts).
  `user_plan` ENUM('free', 'premium', 'gold') NOT NULL DEFAULT 'free',

  PRIMARY KEY (`user_id`),

  UNIQUE (`user_username`),
  UNIQUE (`user_mail`))
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `reported_user`
-- -----------------------------------------------------
CREATE TABLE `reported_user` (
  `reported_user_id` INT NOT NULL AUTO_INCREMENT,
  `reported_user_id_user` INT NOT NULL,
  `reported_user_by_id_user` INT NOT NULL,
  `reported_user_id_event` INT NOT NULL,
  `reported_user_description` VARCHAR(255) NOT NULL,
  `reported_user_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  `reported_user_is_done` TINYINT(1) NOT NULL DEFAULT 0,

  PRIMARY KEY (`reported_user_id`),

  CONSTRAINT `fk_reported_user_user`
    FOREIGN KEY (`reported_user_id_user`)
    REFERENCES `user` (`user_id`),

  CONSTRAINT `fk_reported_user_by_user`
    FOREIGN KEY (`reported_user_by_id_user`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `reported_user_image`
-- -----------------------------------------------------
CREATE TABLE `reported_user_image` (
  `reported_user_image_id` INT NOT NULL AUTO_INCREMENT,
  `reported_user_image_path` VARCHAR(255) NOT NULL,
  `reported_user_image_by_id_reported_user` INT NOT NULL,

  PRIMARY KEY (`reported_user_image_id`),

  CONSTRAINT `fk_reported_user_image_user`
    FOREIGN KEY (`reported_user_image_by_id_reported_user`)
    REFERENCES `reported_user` (`reported_user_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `event`
-- -----------------------------------------------------
CREATE TABLE `event` (
  `event_id` INT NOT NULL AUTO_INCREMENT,
`event_uuid` VARCHAR(36) NOT NULL UNIQUE DEFAULT (UUID()),
  `event_id_host` INT NOT NULL,
  `event_name` VARCHAR(45) NOT NULL,
  `event_date_start` DATE NOT NULL,
  `event_date_end` DATE NOT NULL,
  `event_description` VARCHAR(255) NOT NULL,
  `event_location` VARCHAR(100) NOT NULL,
  `event_creation_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `event_picture` VARCHAR(255) NOT NULL,
 `event_is_ban` TINYINT(1) NOT NULL DEFAULT 0,
  -- Date du ban, remise à NULL au débannissement : un événement banni depuis
  -- plus d'un mois est supprimé définitivement (purgeBannedEvents).
  `event_ban_date` DATETIME NULL DEFAULT NULL,

  `event_link_key` VARCHAR(6) NOT NULL, -- const code = Math.random().toString(36).substring(2, 8).toUpperCase();

  PRIMARY KEY (`event_id`),
  UNIQUE (`event_uuid`),
  UNIQUE (`event_link_key`),

  CONSTRAINT `fk_event_user`
    FOREIGN KEY (`event_id_host`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `reported_event`
-- -----------------------------------------------------
CREATE TABLE `reported_event` (
  `reported_event_id` INT NOT NULL AUTO_INCREMENT,
  -- NULL une fois l'événement supprimé : le signalement reste visible par l'admin.
  `reported_event_id_event` INT NULL,
  `reported_event_by_id_user` INT NOT NULL,
  -- Créateur de l'événement au moment du signalement, pour pouvoir le bannir
  -- même après la suppression de l'événement.
  `reported_event_id_host` INT NOT NULL,
  `reported_event_description` VARCHAR(255) NOT NULL,
  `reported_event_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  `reported_event_is_done` TINYINT(1) NOT NULL DEFAULT 0,

  PRIMARY KEY (`reported_event_id`),

  CONSTRAINT `fk_reported_event_event`
    FOREIGN KEY (`reported_event_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE SET NULL,

  CONSTRAINT `fk_reported_event_user`
    FOREIGN KEY (`reported_event_by_id_user`)
    REFERENCES `user` (`user_id`),

  CONSTRAINT `fk_reported_event_host`
    FOREIGN KEY (`reported_event_id_host`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `reported_event_image`
-- -----------------------------------------------------
CREATE TABLE `reported_event_image` (
  `reported_event_image_id` INT NOT NULL AUTO_INCREMENT,
  `reported_event_image_path` VARCHAR(255) NOT NULL,
  `reported_event_image_by_id_reported_event` INT NOT NULL,

  PRIMARY KEY (`reported_event_image_id`),

  CONSTRAINT `fk_reported_event_image_event`
    FOREIGN KEY (`reported_event_image_by_id_reported_event`)
    REFERENCES `reported_event` (`reported_event_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `reported_bug`
-- -----------------------------------------------------
CREATE TABLE `reported_bug` (
  `reported_bug_id` INT NOT NULL AUTO_INCREMENT,
  `reported_bug_by_id_user` INT NOT NULL,
  `reported_bug_description` VARCHAR(255) NOT NULL,
  `reported_bug_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  `reported_bug_is_done` TINYINT(1) NOT NULL DEFAULT 0,

  PRIMARY KEY (`reported_bug_id`),

  CONSTRAINT `fk_reported_bug_user`
    FOREIGN KEY (`reported_bug_by_id_user`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `reported_bug_image`
-- -----------------------------------------------------
CREATE TABLE `reported_bug_image` (
  `reported_bug_image_id` INT NOT NULL AUTO_INCREMENT,
  `reported_bug_image_path` VARCHAR(255) NOT NULL,
  `reported_bug_image_by_id_reported_bug` INT NOT NULL,

  PRIMARY KEY (`reported_bug_image_id`),

  CONSTRAINT `fk_reported_bug_image_bug`
    FOREIGN KEY (`reported_bug_image_by_id_reported_bug`)
    REFERENCES `reported_bug` (`reported_bug_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `message`
-- -----------------------------------------------------
CREATE TABLE `message` (
  `message_id` INT NOT NULL AUTO_INCREMENT,
  `message_id_event` INT NOT NULL,
  `message_id_user` INT NOT NULL,
  `message_text` TEXT
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci
    NOT NULL,
  `message_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Message cité par une réponse. Remis à NULL si ce message est supprimé.
  `message_reply_to` INT NULL DEFAULT NULL,
  -- Date de la dernière modification, NULL si le message n'a jamais changé.
  `message_edited_at` DATETIME NULL DEFAULT NULL,
  -- Image jointe (chemin sous /uploads), NULL sans image. Un message avec
  -- image peut avoir un texte vide.
  `message_image` VARCHAR(255) NULL DEFAULT NULL,
  -- Message vocal (chemin sous /uploads, AAC .m4a) et sa durée en
  -- millisecondes, NULL sans vocal. Un vocal s'envoie sans texte ni image.
  `message_audio` VARCHAR(255) NULL DEFAULT NULL,
  `message_audio_duration` INT UNSIGNED NULL DEFAULT NULL,
  -- Aperçu du premier lien du message (balises Open Graph du site), NULL
  -- sans lien ou si le site n'en fournit pas.
  `message_link_url` VARCHAR(2048) NULL DEFAULT NULL,
  `message_link_site` VARCHAR(100)
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
  `message_link_title` VARCHAR(200)
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
  `message_link_description` VARCHAR(300)
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
  `message_link_image` VARCHAR(2048) NULL DEFAULT NULL,

  PRIMARY KEY (`message_id`),

  CONSTRAINT `fk_message_user`
    FOREIGN KEY (`message_id_user`)
    REFERENCES `user` (`user_id`),

  CONSTRAINT `fk_message_event`
    FOREIGN KEY (`message_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_message_reply_to`
    FOREIGN KEY (`message_reply_to`)
    REFERENCES `message` (`message_id`)
    ON DELETE SET NULL)
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `message_read`
-- -----------------------------------------------------
CREATE TABLE message_read (
    message_read_id INT AUTO_INCREMENT PRIMARY KEY,
    message_read_id_message INT NOT NULL,
    message_read_user_id INT NOT NULL,
    message_read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (message_read_id_message)
        REFERENCES message(message_id)
        ON DELETE CASCADE,

    FOREIGN KEY (message_read_user_id)
        REFERENCES user(user_id)
        ON DELETE CASCADE
)ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `message_reaction`
-- -----------------------------------------------------
-- Un utilisateur peut mettre plusieurs emojis sur un message, mais chaque
-- emoji une seule fois. Collation binaire : en utf8mb4_unicode_ci, des emojis
-- différents sont considérés égaux et heurteraient la contrainte d'unicité.
CREATE TABLE `message_reaction` (
  `message_reaction_id` INT NOT NULL AUTO_INCREMENT,
  `message_reaction_id_message` INT NOT NULL,
  `message_reaction_id_user` INT NOT NULL,
  `message_reaction_emoji` VARCHAR(16)
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_bin
    NOT NULL,

  PRIMARY KEY (`message_reaction_id`),

  UNIQUE KEY `uq_message_reaction` (
    `message_reaction_id_message`,
    `message_reaction_id_user`,
    `message_reaction_emoji`
  ),

  CONSTRAINT `fk_message_reaction_message`
    FOREIGN KEY (`message_reaction_id_message`)
    REFERENCES `message` (`message_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_message_reaction_user`
    FOREIGN KEY (`message_reaction_id_user`)
    REFERENCES `user` (`user_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `budget`
-- -----------------------------------------------------
CREATE TABLE `budget` (
  `budget_id` INT NOT NULL AUTO_INCREMENT,
  `budget_id_event` INT NOT NULL,
  `budget_id_user` INT NOT NULL,
  `budget_name` VARCHAR(255) NOT NULL,
  `budget_price` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `budget_creation_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`budget_id`),

  CONSTRAINT `fk_budget_user`
    FOREIGN KEY (`budget_id_user`)
    REFERENCES `user` (`user_id`),

  CONSTRAINT `fk_budget_event`
    FOREIGN KEY (`budget_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `todo`
-- -----------------------------------------------------
CREATE TABLE `todo` (
  `todo_id` INT NOT NULL AUTO_INCREMENT,
  `todo_id_event` INT NOT NULL,
  `todo_id_user` INT NOT NULL,
  `todo_name` VARCHAR(255) NOT NULL,
  `todo_creation_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `todo_deadline` DATETIME NULL,

  `todo_is_done` TINYINT(1) NOT NULL DEFAULT 0,

  PRIMARY KEY (`todo_id`),

  CONSTRAINT `fk_todo_user`
    FOREIGN KEY (`todo_id_user`)
    REFERENCES `user` (`user_id`),

  CONSTRAINT `fk_todo_event`
    FOREIGN KEY (`todo_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `reservation`
-- -----------------------------------------------------
CREATE TABLE `reservation` (
  `reservation_id` INT NOT NULL AUTO_INCREMENT,
  `reservation_id_event` INT NOT NULL,
  `reservation_id_user` INT NOT NULL,
  `reservation_name` VARCHAR(255) NOT NULL,
  -- Icône et filtre du wallet.
  `reservation_type` ENUM('hebergement', 'transport', 'restaurant', 'activite', 'autre') NOT NULL DEFAULT 'autre',
  `reservation_date_start` DATE NOT NULL,
  -- Facultatifs : une nuit d'hôtel, un vol avec heures de départ et d'arrivée.
  `reservation_time_start` TIME NULL,
  `reservation_date_end` DATE NULL,
  `reservation_time_end` TIME NULL,
  `reservation_location` VARCHAR(255) NOT NULL,
  `reservation_description` VARCHAR(255) NOT NULL,
  `reservation_link` VARCHAR(255) NULL,
  `reservation_picture` VARCHAR(255) NOT NULL,
  `reservation_creation_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`reservation_id`),

  CONSTRAINT `fk_reservation_event`
    FOREIGN KEY (`reservation_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_reservation_user`
    FOREIGN KEY (`reservation_id_user`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `reservation_document`
-- -----------------------------------------------------
-- Billets et confirmations d'une réservation (PDF ou image). Les fichiers
-- sont stockés hors de public/ (private/reservations/) et servis par une
-- route réservée aux participants.
CREATE TABLE `reservation_document` (
  `document_id` INT NOT NULL AUTO_INCREMENT,
  `document_id_reservation` INT NOT NULL,
  `document_id_user` INT NOT NULL,
  -- Nom d'origine, rendu au téléchargement.
  `document_name` VARCHAR(255) NOT NULL,
  -- Nom donné par multer dans private/reservations/.
  `document_file` VARCHAR(64) NOT NULL,
  `document_creation_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`document_id`),

  CONSTRAINT `fk_document_reservation`
    FOREIGN KEY (`document_id_reservation`)
    REFERENCES `reservation` (`reservation_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_document_user`
    FOREIGN KEY (`document_id_user`)
    REFERENCES `user` (`user_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `gallery`
-- -----------------------------------------------------
CREATE TABLE `gallery` (
  `gallery_id` INT NOT NULL AUTO_INCREMENT,
  `gallery_id_event` INT NOT NULL,
  `gallery_id_user` INT NOT NULL,
  `gallery_link` VARCHAR(255) NOT NULL,
  `gallery_description` VARCHAR(255) NULL,
  `gallery_creation_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`gallery_id`),

  CONSTRAINT `fk_gallery_event`
    FOREIGN KEY (`gallery_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_gallery_user`
    FOREIGN KEY (`gallery_id_user`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `gallery_like`
-- -----------------------------------------------------
CREATE TABLE `gallery_like` (
  `gallery_like_id_gallery` INT NOT NULL,
  `gallery_like_id_user` INT NOT NULL,

  PRIMARY KEY (`gallery_like_id_gallery`, `gallery_like_id_user`),

  CONSTRAINT `fk_like_gallery`
    FOREIGN KEY (`gallery_like_id_gallery`)
    REFERENCES `gallery` (`gallery_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_like_user`
    FOREIGN KEY (`gallery_like_id_user`)
    REFERENCES `user` (`user_id`)
    ON DELETE CASCADE
) ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `event_user_ban`
-- -----------------------------------------------------
CREATE TABLE `event_user_ban` (
  `eub_id_event` INT NOT NULL,
  `eub_id_user` INT NOT NULL,

  PRIMARY KEY (`eub_id_event`, `eub_id_user`),

  CONSTRAINT `fk_eub_event`
    FOREIGN KEY (`eub_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_eub_user`
    FOREIGN KEY (`eub_id_user`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `event_user_joining`
-- -----------------------------------------------------
CREATE TABLE `event_user_joining` (
  `euj_id_event` INT NOT NULL,
  `euj_id_user` INT NOT NULL,
  -- Notifications push coupées par le membre pour cet événement.
  `euj_muted` TINYINT(1) NOT NULL DEFAULT 0,

  PRIMARY KEY (`euj_id_event`, `euj_id_user`),

  CONSTRAINT `fk_euj_event`
    FOREIGN KEY (`euj_id_event`)
    REFERENCES `event` (`event_id`)
    ON DELETE CASCADE,

  CONSTRAINT `fk_euj_user`
    FOREIGN KEY (`euj_id_user`)
    REFERENCES `user` (`user_id`))
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `push_token`
-- -----------------------------------------------------
-- Jeton Expo d'un téléphone (app mobile) : un appareil n'appartient qu'à
-- un seul compte à la fois, le dernier connecté.
CREATE TABLE `push_token` (
  `push_token_id` INT NOT NULL AUTO_INCREMENT,
  `push_token_value` VARCHAR(255) NOT NULL,
  `push_token_id_user` INT NOT NULL,
  `push_token_created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`push_token_id`),

  UNIQUE (`push_token_value`),

  CONSTRAINT `fk_push_token_user`
    FOREIGN KEY (`push_token_id_user`)
    REFERENCES `user` (`user_id`)
    ON DELETE CASCADE)
ENGINE = InnoDB;
