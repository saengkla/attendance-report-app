'use strict';
require('dotenv').config();

const required = ['JWT_SECRET', 'ENCRYPTION_KEY'];
for (const k of required) {
  if (!process.env[k]) {
    console.error(`[FATAL] Missing env: ${k}`);
    process.exit(1);
  }
}

module.exports = {
  port: Number(process.env.APP_PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: (process.env.CORS_ORIGINS || '*').split(',').map(s => s.trim()),

  hi: {
    host: process.env.HI_DB_HOST,
    port: Number(process.env.HI_DB_PORT || 3306),
    database: process.env.HI_DB_NAME,
    user: process.env.HI_DB_USER,
    password: process.env.HI_DB_PASSWORD,
  },
// หาบล็อก hosxp ใน env.js แล้วแก้เป็นแบบนี้
  hosxp: {
    host: process.env.HOSXP_DB_HOST,
    port: Number(process.env.HOSXP_DB_PORT || 3306),
    database: process.env.HOSXP_DB_NAME,
    user: process.env.HOSXP_DB_USER,
    password: process.env.HOSXP_DB_PASSWORD,
    userTable: (process.env.HOSXP_USER_TABLE || 'opduser').trim(),
    userCol: (process.env.HOSXP_USER_COLUMN || 'loginname').trim(),
    passCol: (process.env.HOSXP_PASS_COLUMN || 'passweb').trim(),
    passHash: (process.env.HOSXP_PASS_HASH || 'md5').toLowerCase().trim(),
    roleCol: (process.env.HOSXP_ROLE_COLUMN || '').trim(),
    activeCol: (process.env.HOSXP_ACTIVE_COLUMN || '').trim(),
    activeValue: (process.env.HOSXP_ACTIVE_VALUE || '').trim(),
  },
  app: {
    host: process.env.APP_DB_HOST || 'localhost',
    port: Number(process.env.APP_DB_PORT || 3306),
    database: process.env.APP_DB_NAME,
    user: process.env.APP_DB_USER,
    password: process.env.APP_DB_PASSWORD,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  encryptionKey: process.env.ENCRYPTION_KEY,
  totp: {
    issuer: process.env.TOTP_ISSUER || 'Attendance Report System',
    window: Number(process.env.TOTP_WINDOW || 1),
  },
  login: {
    maxAttempts: Number(process.env.MAX_LOGIN_ATTEMPTS || 5),
    lockMinutes: Number(process.env.LOGIN_LOCK_MINUTES || 15),
  },
  checktype: {
    in: process.env.CHECKTYPE_IN || '0',
    out: process.env.CHECKTYPE_OUT || '1',
  },
};