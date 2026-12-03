'use strict';
const { hiPool } = require('../config/db');

async function getDepartments(req, res, next) {
  try {
    const [rows] = await hiPool.query(
      `SELECT dprtmcode, dprtmname FROM psn_dprtm
        ORDER BY dprtmname ASC` // ลบ WHERE COALESCE(disable_w,'0') <> '1' ออก
    );
    res.json(rows);
  } catch (e) { next(e); }
}

async function getEmployees(req, res, next) {
  try {
    const { department, keyword, page = 1, limit = 50 } = req.query;
    const where = [];
    const params = [];
    if (department) { where.push('p.dprtmcode = ?'); params.push(department); }
    if (keyword) {
      where.push('(p.pcode LIKE ? OR p.fname LIKE ? OR p.lname LIKE ?)');
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const offset = (Number(page) - 1) * Number(limit);

    const [rows] = await hiPool.query(
      `SELECT p.pcode, p.pname, p.fname, p.lname, p.dprtmcode, d.dprtmname
         FROM p_psn p
         LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
         ${whereSql}
         ORDER BY p.fname ASC, p.lname ASC
         LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );
    res.json(rows);
  } catch (e) { next(e); }
}

async function getEmployeeByPcode(req, res, next) {
  try {
    const [rows] = await hiPool.query(
      `SELECT p.*, d.dprtmname
         FROM p_psn p
         LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
         WHERE p.pcode = ? LIMIT 1`,
      [req.params.pcode]
    );
    if (!rows.length) return res.status(404).json({ error: 'ไม่พบเจ้าหน้าที่' });
    res.json(rows[0]);
  } catch (e) { next(e); }
}

module.exports = { getDepartments, getEmployees, getEmployeeByPcode };