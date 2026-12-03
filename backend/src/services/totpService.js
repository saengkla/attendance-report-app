'use strict';
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const crypto = require('crypto');
const env = require('../config/env');
const { encrypt, decrypt } = require('../utils/crypto');

authenticator.options = { window: env.totp.window };

function generateSecret() {
  return authenticator.generateSecret();
}

function buildOtpAuthUrl(username, secret) {
  return authenticator.keyuri(username, env.totp.issuer, secret);
}

async function makeQrDataUrl(otpAuthUrl) {
  return QRCode.toDataURL(otpAuthUrl, { width: 240, margin: 1 });
}

function verifyToken(token, secret) {
  if (!token || !secret) return false;
  try {
    return authenticator.verify({ token: String(token).replace(/\s/g, ''), secret });
  } catch {
    return false;
  }
}

function encryptSecret(secret) { return encrypt(secret); }
function decryptSecret(enc)   { return decrypt(enc); }

function generateRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () =>
    crypto.randomBytes(5).toString('hex').toUpperCase().match(/.{1,5}/g).join('-')
  );
}

function normalizeRecoveryCode(code) {
  return String(code || '').toUpperCase().replace(/\s|-/g, '');
}

module.exports = {
  generateSecret,
  buildOtpAuthUrl,
  makeQrDataUrl,
  verifyToken,
  encryptSecret,
  decryptSecret,
  generateRecoveryCodes,
  normalizeRecoveryCode,
};