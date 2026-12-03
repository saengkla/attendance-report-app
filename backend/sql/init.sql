-- ฐานข้อมูลระบบ (attendance_app) ไม่ใช่ฐานข้อมูล HOSxP
CREATE DATABASE IF NOT EXISTS attendance_app
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE attendance_app;

-- 2FA ของผู้ใช้
CREATE TABLE IF NOT EXISTS app_users_2fa (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  totp_secret VARCHAR(255) NULL,           -- เข้ารหัส AES-256-GCM
  is_2fa_enabled TINYINT NOT NULL DEFAULT 0,
  recovery_codes TEXT NULL,                -- เข้ารหัส (JSON array)
  role VARCHAR(20) NOT NULL DEFAULT 'viewer',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL,
  last_login_ip VARCHAR(45) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NULL,
  action VARCHAR(50) NOT NULL,
  detail TEXT NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_username (username),
  INDEX idx_action (action),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Login attempts (Rate limit server-side)
CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  ip VARCHAR(45) NULL,
  success TINYINT NOT NULL DEFAULT 0,
  reason VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_time (username, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mapping CHECKTYPE (ผู้ดูแลระบบปรับได้)
CREATE TABLE IF NOT EXISTS checktype_mapping (
  id INT AUTO_INCREMENT PRIMARY KEY,
  checktype VARCHAR(10) NOT NULL UNIQUE,
  label VARCHAR(50) NOT NULL,
  is_in TINYINT NOT NULL DEFAULT 0,
  is_out TINYINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO checktype_mapping (checktype, label, is_in, is_out) VALUES
  ('0', 'เข้า', 1, 0),
  ('1', 'ออก', 0, 1);