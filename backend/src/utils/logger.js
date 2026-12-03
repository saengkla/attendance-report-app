'use strict';
const pino = require('pino');
const env = require('../config/env');

const logger = pino({
  level: env.nodeEnv === 'production' ? 'info' : 'debug',
  redact: ['req.headers.authorization', 'password', 'totp', 'totp_secret'],
});

module.exports = logger;