'use strict';
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { appPool } = require('../config/db');
const { verifyHosxpCredentials } = require('../services/hosxpAuthService');
const totp = require('../services/totpService');
const { logAudit } = require('../services/auditService');
const { encrypt, decrypt } = require('../utils/crypto');
const logger = require('../utils/logger');

const signToken = (username, role) =>
  jwt.sign({ username, role }, env.jwt.secret, { expiresIn: env.jwt.expiresIn });

async function recordAttempt(username, ip, success, reason) {
  try {
    await appPool.query(
      'INSERT INTO login_attempts (username, ip, success, reason) VALUES (?,?,?,?)',
      [username, ip, success ? 1 : 0, reason || null]
    );
  } catch (e) {
    logger.warn({ err: e.message }, 'recordAttempt failed');
  }
}

async function countFailedAttempts(username) {
  const [rows] = await appPool.query(
    `SELECT COUNT(*) AS cnt FROM login_attempts
      WHERE username = ? AND success = 0 AND created_at > (NOW() - INTERVAL ? MINUTE)`,
    [username, env.login.lockMinutes]
  );
  return Number(rows[0].cnt);
}

async function getOrCreateUser(username) {
  const [rows] = await appPool.query(
    'SELECT * FROM app_users_2fa WHERE username = ? LIMIT 1',
    [username]
  );
  if (rows.length) return rows[0];
  const [r] = await appPool.query(
    'INSERT INTO app_users_2fa (username) VALUES (?)',
    [username]
  );
  const [created] = await appPool.query('SELECT * FROM app_users_2fa WHERE id = ?', [r.insertId]);
  return created[0];
}

/**
 * ขั้นที่ 1: ตรวจสอบ Username/Password กับ HOSxP
 * คืนค่า: { next: 'setup_2fa' | 'verify_2fa', tempToken? , username }
 */
async function login(req, res, next) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'กรุณากรอก Username และ Password' });
    }

    const failed = await countFailedAttempts(username);
    if (failed >= env.login.maxAttempts) {
      await recordAttempt(username, req.ip, false, 'locked');
      await logAudit({ username, action: 'LOGIN_LOCKED', req });
      return res.status(429).json({
        error: `บัญชีถูกล็อกชั่วคราว กรุณาลองใหม่ในอีก ${env.login.lockMinutes} นาที`,
      });
    }

    const result = await verifyHosxpCredentials(username, password);
    if (!result.ok) {
      await recordAttempt(username, req.ip, false, result.reason);
      await logAudit({ username, action: 'LOGIN_FAILED', detail: { reason: result.reason }, req });
      return res.status(401).json({ error: 'Username หรือ Password ไม่ถูกต้อง' });
    }

    await recordAttempt(username, req.ip, true, null);
    const user = await getOrCreateUser(username);

    // ยังไม่เปิด 2FA → ให้ setup
    if (!user.is_2fa_enabled) {
      const secret = totp.generateSecret();
      const otpUrl = totp.buildOtpAuthUrl(username, secret);
      const qr = await totp.makeQrDataUrl(otpUrl);

      // เก็บ secret แบบเข้ารหัส (ยังไม่ enable)
      await appPool.query(
        'UPDATE app_users_2fa SET totp_secret = ?, role = ? WHERE username = ?',
        [totp.encryptSecret(secret), result.role, username]
      );

      const temp = jwt.sign(
        { username, stage: 'setup_2fa', role: result.role },
        env.jwt.secret,
        { expiresIn: '10m' }
      );

      await logAudit({ username, action: 'LOGIN_OK_NEED_2FA_SETUP', req });
      return res.json({
        next: 'setup_2fa',
        tempToken: temp,
        username,
        qrDataUrl: qr,
        secret, // แสดงให้ผู้ใช้กรอกเองในหน้าตั้งค่าเท่านั้น
        issuer: env.totp.issuer,
      });
    }

    // เปิด 2FA แล้ว → ให้กรอกรหัส
    const temp = jwt.sign(
      { username, stage: 'verify_2fa', role: result.role },
      env.jwt.secret,
      { expiresIn: '10m' }
    );
    await logAudit({ username, action: 'LOGIN_OK_NEED_2FA', req });
    return res.json({ next: 'verify_2fa', tempToken: temp, username });
  } catch (e) { next(e); }
}

/**
 * ขั้นที่ 2: ยืนยัน 2FA ด้วย tempToken
 */
async function verify2FA(req, res, next) {
  try {
    const { tempToken, token } = req.body;
    if (!tempToken || !token) return res.status(400).json({ error: 'ข้อมูลไม่ครบ' });

    let decoded;
    try { decoded = jwt.verify(tempToken, env.jwt.secret); }
    catch { return res.status(401).json({ error: 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่' }); }

    if (decoded.stage !== 'verify_2fa') {
      return res.status(400).json({ error: 'ขั้นตอนไม่ถูกต้อง' });
    }

    const [rows] = await appPool.query(
      'SELECT * FROM app_users_2fa WHERE username = ? LIMIT 1',
      [decoded.username]
    );
    if (!rows.length || !rows[0].is_2fa_enabled) {
      return res.status(400).json({ error: 'ยังไม่ได้ตั้งค่า 2FA' });
    }

    const secret = totp.decryptSecret(rows[0].totp_secret);
    if (!totp.verifyToken(token, secret)) {
      await logAudit({ username: decoded.username, action: 'VERIFY_2FA_FAILED', req });
      return res.status(401).json({ error: 'รหัส 2FA ไม่ถูกต้อง' });
    }

    await appPool.query(
      `UPDATE app_users_2fa SET last_login_at = NOW(), last_login_ip = ?, role = ? WHERE username = ?`,
      [req.ip, decoded.role, decoded.username]
    );

    const accessToken = signToken(decoded.username, decoded.role);
    await logAudit({ username: decoded.username, action: 'LOGIN_SUCCESS', req });
    return res.json({ token: accessToken, username: decoded.username, role: decoded.role });
  } catch (e) { next(e); }
}

/**
 * ยืนยันการตั้งค่า 2FA ครั้งแรก (รับ token 6 หลัก)
 */
async function confirmSetup2FA(req, res, next) {
  try {
    const { tempToken, token } = req.body;
    let decoded;
    try { decoded = jwt.verify(tempToken, env.jwt.secret); }
    catch { return res.status(401).json({ error: 'Session หมดอายุ' }); }

    if (decoded.stage !== 'setup_2fa') {
      return res.status(400).json({ error: 'ขั้นตอนไม่ถูกต้อง' });
    }

    const [rows] = await appPool.query(
      'SELECT * FROM app_users_2fa WHERE username = ? LIMIT 1',
      [decoded.username]
    );
    if (!rows.length || !rows[0].totp_secret) {
      return res.status(400).json({ error: 'ไม่พบ secret กรุณาเริ่มตั้งค่าใหม่' });
    }
    const secret = totp.decryptSecret(rows[0].totp_secret);
    if (!totp.verifyToken(token, secret)) {
      return res.status(401).json({ error: 'รหัส 6 หลักไม่ถูกต้อง' });
    }

    const codes = totp.generateRecoveryCodes(8);
    const encCodes = encrypt(JSON.stringify(codes));

    await appPool.query(
      `UPDATE app_users_2fa
          SET is_2fa_enabled = 1, recovery_codes = ?, last_login_at = NOW(), last_login_ip = ?
        WHERE username = ?`,
      [encCodes, req.ip, decoded.username]
    );

    const accessToken = signToken(decoded.username, decoded.role);
    await logAudit({ username: decoded.username, action: '2FA_SETUP_COMPLETED', req });
    return res.json({
      token: accessToken,
      username: decoded.username,
      role: decoded.role,
      recoveryCodes: codes,
    });
  } catch (e) { next(e); }
}

/**
 * เข้าสู่ระบบด้วย Recovery Code
 */
async function useRecoveryCode(req, res, next) {
  try {
    const { tempToken, recoveryCode } = req.body;
    let decoded;
    try { decoded = jwt.verify(tempToken, env.jwt.secret); }
    catch { return res.status(401).json({ error: 'Session หมดอายุ' }); }

    const [rows] = await appPool.query(
      'SELECT * FROM app_users_2fa WHERE username = ? LIMIT 1',
      [decoded.username]
    );
    if (!rows.length || !rows[0].recovery_codes) {
      return res.status(400).json({ error: 'ไม่พบ Recovery Code' });
    }
    const list = JSON.parse(decrypt(rows[0].recovery_codes) || '[]');
    const input = totp.normalizeRecoveryCode(recoveryCode);
    const idx = list.findIndex(c => totp.normalizeRecoveryCode(c) === input);
    if (idx === -1) {
      await logAudit({ username: decoded.username, action: 'RECOVERY_CODE_FAILED', req });
      return res.status(401).json({ error: 'Recovery Code ไม่ถูกต้องหรือถูกใช้แล้ว' });
    }
    list.splice(idx, 1);
    await appPool.query(
      'UPDATE app_users_2fa SET recovery_codes = ? WHERE username = ?',
      [encrypt(JSON.stringify(list)), decoded.username]
    );

    const accessToken = signToken(decoded.username, decoded.role);
    await logAudit({ username: decoded.username, action: 'LOGIN_RECOVERY_SUCCESS', req });
    return res.json({ token: accessToken, username: decoded.username, role: decoded.role });
  } catch (e) { next(e); }
}

/**
 * Admin รีเซ็ต 2FA ของผู้ใช้
 */
async function reset2FA(req, res, next) {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'ต้องเป็น Admin' });
    const { username } = req.body;
    await appPool.query(
      `UPDATE app_users_2fa
          SET is_2fa_enabled = 0, totp_secret = NULL, recovery_codes = NULL
        WHERE username = ?`,
      [username]
    );
    await logAudit({ username: req.user.username, action: 'ADMIN_RESET_2FA', detail: { target: username }, req });
    res.json({ ok: true, message: `รีเซ็ต 2FA ของ ${username} สำเร็จ` });
  } catch (e) { next(e); }
}

async function me(req, res) {
  res.json({ username: req.user.username, role: req.user.role });
}

async function logout(req, res) {
  await logAudit({ username: req.user?.username, action: 'LOGOUT', req });
  res.json({ ok: true });
}

module.exports = { login, verify2FA, confirmSetup2FA, useRecoveryCode, reset2FA, me, logout };