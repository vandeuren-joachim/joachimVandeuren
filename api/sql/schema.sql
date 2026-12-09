CREATE TABLE IF NOT EXISTS companies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_companies_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('superadmin', 'noc_admin', 'security', 'client', 'badgeowner') NOT NULL,
  status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY ix_users_company_role (company_id, role),
  CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE RESTRICT,
  CONSTRAINT ck_client_requires_company CHECK (role <> 'client' OR company_id IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  csrf_token CHAR(43) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (token_hash),
  KEY ix_user_sessions_user_expiry (user_id, expires_at),
  CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS data_centers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  address VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_data_centers_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS halls (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  data_center_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_halls_center_name (data_center_id, name),
  CONSTRAINT fk_halls_data_center FOREIGN KEY (data_center_id) REFERENCES data_centers (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS server_rooms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  hall_id BIGINT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_server_rooms_hall_name (hall_id, name),
  KEY ix_server_rooms_company (company_id),
  CONSTRAINT fk_server_rooms_hall FOREIGN KEY (hall_id) REFERENCES halls (id) ON DELETE CASCADE,
  CONSTRAINT fk_server_rooms_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS badge_owners (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  badge_number VARCHAR(80) NOT NULL,
  first_name VARCHAR(120) NOT NULL,
  last_name VARCHAR(120) NOT NULL,
  phone VARCHAR(40) NULL,
  owner_type ENUM('long_term', 'temporary') NOT NULL,
  status ENUM('active', 'suspended', 'revoked') NOT NULL DEFAULT 'active',
  expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_badge_owners_user (user_id),
  UNIQUE KEY uq_badge_owners_badge_number (badge_number),
  KEY ix_badge_owners_company_status (company_id, status),
  CONSTRAINT fk_badge_owners_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_badge_owners_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
  CONSTRAINT ck_temporary_expiry CHECK (
    (owner_type = 'temporary' AND expires_at IS NOT NULL) OR
    (owner_type = 'long_term' AND expires_at IS NULL)
  )
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS badges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  badge_owner_id BIGINT UNSIGNED NOT NULL,
  serial_number VARCHAR(80) NOT NULL,
  status ENUM('active', 'suspended', 'revoked') NOT NULL DEFAULT 'active',
  valid_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  valid_until DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_badges_serial_number (serial_number),
  KEY ix_badges_owner_status (badge_owner_id, status),
  CONSTRAINT fk_badges_owner FOREIGN KEY (badge_owner_id) REFERENCES badge_owners (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS badge_owner_room_access (
  badge_owner_id BIGINT UNSIGNED NOT NULL,
  server_room_id BIGINT UNSIGNED NOT NULL,
  granted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (badge_owner_id, server_room_id),
  CONSTRAINT fk_access_owner FOREIGN KEY (badge_owner_id) REFERENCES badge_owners (id) ON DELETE CASCADE,
  CONSTRAINT fk_access_room FOREIGN KEY (server_room_id) REFERENCES server_rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB;
