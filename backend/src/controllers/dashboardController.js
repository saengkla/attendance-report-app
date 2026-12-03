'use strict';
const { hiPool } = require('../config/db');
const { loadChecktypeMapping } = require('../services/reportService');

async function getStats(req, res, next) {
  try {
    const { start_date, end_date } = req.query;
    const end = end_date || new Date().toISOString().slice(0, 10);
    const start = start_date || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [[empCnt]] = await hiPool.query('SELECT COUNT(*) AS cnt FROM p_psn');
    const [[deptCnt]] = await hiPool.query('SELECT COUNT(*) AS cnt FROM psn_dprtm');
    
    const [[rangeScans]] = await hiPool.query(
      'SELECT COUNT(*) AS cnt, COUNT(DISTINCT PCODE) AS people FROM psn_checkinout WHERE REGIST_DATE BETWEEN ? AND ?',
      [start, end]
    );

   const [dailyChart] = await hiPool.query(
      `SELECT REGIST_DATE AS date, COUNT(*) AS total, COUNT(DISTINCT PCODE) AS people
         FROM psn_checkinout
        WHERE REGIST_DATE BETWEEN ? AND ?
        GROUP BY REGIST_DATE ORDER BY REGIST_DATE ASC`,
      [start, end]
    );

      const [monthlyChart] = await hiPool.query(
      `SELECT DATE_FORMAT(REGIST_DATE,'%Y-%m') AS month, COUNT(*) AS total
         FROM psn_checkinout
        WHERE REGIST_DATE >= DATE_SUB(?, INTERVAL 12 MONTH) AND REGIST_DATE <= ?
        GROUP BY month ORDER BY month ASC`,
      [end, end]
    );

    const [byDept] = await hiPool.query(
      `SELECT d.dprtmname AS department, COUNT(c.id) AS total
         FROM psn_checkinout c
         LEFT JOIN p_psn p ON p.pcode = c.PCODE
         LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
        WHERE c.REGIST_DATE BETWEEN ? AND ?
        GROUP BY d.dprtmname
        ORDER BY total DESC LIMIT 10`,
      [start, end]
    );

    const mapping = await loadChecktypeMapping();
    const inTypes = [...mapping.entries()].filter(([, v]) => v.in).map(([k]) => k);
    const inPlaceholder = inTypes.length ? inTypes.map(() => '?').join(',') : "''";

    // ใช้ Subquery แทน WITH (CTE) เพื่อรองรับ MySQL 5.5
    const baseSql = `
      SELECT p.pcode,
             CONCAT(IFNULL(p.pname,''), IFNULL(p.fname,''), ' ', IFNULL(p.lname,'')) AS full_name,
             d.dprtmname AS department_name,
             COUNT(*) AS total_days
      FROM (
        SELECT c.PCODE, c.REGIST_DATE,
               MIN(CASE WHEN c.CHECKTYPE IN (${inPlaceholder}) THEN c.REGIST_TIME END) AS first_in_time
        FROM psn_checkinout c
        WHERE c.REGIST_DATE BETWEEN ? AND ?
        GROUP BY c.PCODE, c.REGIST_DATE
        HAVING first_in_time IS NOT NULL
      ) AS daily_scans
      JOIN p_psn p ON p.pcode = daily_scans.PCODE
      LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
      WHERE
    `;

    const lateCondition = `
      NOT (
        (daily_scans.first_in_time >= '23:30:00' AND daily_scans.first_in_time <= '23:59:59') OR
        (daily_scans.first_in_time >= '00:00:00' AND daily_scans.first_in_time <= '00:15:59') OR
        (daily_scans.first_in_time > '00:15:59' AND daily_scans.first_in_time <= '08:15:59') OR
        (daily_scans.first_in_time >= '15:30:00' AND daily_scans.first_in_time <= '16:15:59')
      )
    `;

    const punctualCondition = `
      (
        (daily_scans.first_in_time >= '23:30:00' AND daily_scans.first_in_time <= '23:59:59') OR
        (daily_scans.first_in_time >= '00:00:00' AND daily_scans.first_in_time <= '00:15:59') OR
        (daily_scans.first_in_time > '00:15:59' AND daily_scans.first_in_time <= '08:15:59') OR
        (daily_scans.first_in_time >= '15:30:00' AND daily_scans.first_in_time <= '16:15:59')
      )
    `;

    const groupBy = `GROUP BY p.pcode, p.pname, p.fname, p.lname, d.dprtmname ORDER BY total_days DESC LIMIT 30`;

    const [lateEmployees] = await hiPool.query(`${baseSql} ${lateCondition} ${groupBy}`, [...inTypes, start, end]);
    const [punctualEmployees] = await hiPool.query(`${baseSql} ${punctualCondition} ${groupBy}`, [...inTypes, start, end]);

    res.json({
      summary: {
        employees: empCnt.cnt,
        departments: deptCnt.cnt,
        rangePeople: rangeScans.people,
        rangeScans: rangeScans.cnt,
      },
      dailyChart,
      monthlyChart,
      byDept,
      lateEmployees,
      punctualEmployees,
      dateRange: { start, end }
    });
  } catch (e) { next(e); }
}

module.exports = { getStats };