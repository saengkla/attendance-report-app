'use strict';
const logger = require('../utils/logger');

function notFound(req, res) {
  res.status(404).json({ error: 'ไม่พบ endpoint' });
}

function errorHandler(err, req, res, _next) {
  logger.error({ err: err.message, stack: err.stack, path: req.path });
  const status = err.status || 500;
  const message = err.expose ? err.message : 'เกิดข้อผิดพลาดภายในระบบ';
  res.status(status).json({ error: message, code: err.code });
}

module.exports = { notFound, errorHandler };