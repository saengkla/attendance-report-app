'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { hosxpPool } = require('../config/db');
const env = require('../config/env');

/**
 * ตรวจสอบ Username/Password กับ HOSxP
 * รองรับ hash: md5 | sha1 | bcrypt | plain
 * ตั้งค่าผ่าน env HOSXP_PASS_HASH
 */
async function verifyHosxpCredentials(username, password) {
  if (!username || !password) return { ok: false, reason: 'missing' };

  const { userTable, userCol, passCol, passHash, roleCol, activeCol, activeValue } = env.hosxp;

  // dynamic SQL — ใช้ identifier จาก env เท่านั้น (ไม่ใช่ user input)
  const cols = [`\`${passCol}\` AS pass_hash`];
  if (roleCol) cols.push(`\`${roleCol}\` AS role_value`);
  if (activeCol) cols.push(`\`${activeCol}\` AS active_value`);

  const sql = `SELECT ${cols.join(', ')}
               FROM \`${userTable}\`
               WHERE \`${userCol}\` = ?
               LIMIT 1`;
  const [rows] = await hosxpPool.query(sql, [username]);
  if (!rows.length) return { ok: false, reason: 'not_found' };

  const row = rows[0];

  // ตรวจ active (ถ้ามี)
  if (activeCol && activeValue !== '') {
    if (String(row.active_value) !== String(activeValue)) {
      return { ok: false, reason: 'inactive' };
    }
  }

  // ตรวจ password ตาม hash type
  let passOk = false;
  const stored = String(row.pass_hash || '');
  switch (passHash) {
    case 'md5':
      passOk = crypto.createHash('md5').update(password).digest('hex') === stored.toLowerCase();
      break;
    case 'sha1':
      passOk = crypto.createHash('sha1').update(password).digest('hex') === stored.toLowerCase();
      break;
    case 'bcrypt':
      passOk = await bcrypt.compare(password, stored);
      break;
    case 'plain':
    default:
      passOk = password === stored;
  }
  if (!passOk) return { ok: false, reason: 'bad_password' };

  // map role
  let role = 'viewer';
  if (roleCol && row.role_value) {
    const r = String(row.role_value).toLowerCase();
    if (['admin', 'hr', 'manager', 'viewer'].includes(r)) role = r;
    else if (r === 'department manager') role = 'manager';
  }
  return { ok: true, role };
}

module.exports = { verifyHosxpCredentials };