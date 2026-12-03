'use strict';
const { appPool } = require('../config/db');
const logger = require('../utils/logger');

async function logAudit({ username, action, detail, req }) {
  try {
    await appPool.query(
      `INSERT INTO audit_logs (username, action, detail, ip, user_agent) VALUES (?,?,?,?,?)`,
      [
        username || null,
        action,
        detail ? JSON.stringify(detail) : null,
        req?.ip || null,
        (req?.headers?.['user-agent'] || '').slice(0, 255),
      ]
    );
  } catch (e) {
    logger.error({ err: e.message }, 'audit log failed');
  }
}

module.exports = { logAudit };