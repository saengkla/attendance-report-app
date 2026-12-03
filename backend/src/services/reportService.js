'use strict';
const { hiPool, appPool } = require('../config/db');
const env = require('../config/env');

// ฟังก์ชันตรวจสอบสถานะเวลา (ทันเวลา / มาสาย)
function getPunctualityStatus(time) {
  if (!time) return '-';
  const t = String(time);

  // 3. เวรดึก (23:30:00 - 23:59:59 หรือ 00:00:00 - 00:15:59)
  if (t >= '23:30:00' && t <= '23:59:59') return 'ทันเวลา';
  if (t >= '00:00:00' && t <= '00:15:59') return 'ทันเวลา';

  // 1. เวรเช้า (ก่อนหรือเท่ากับ 08:15:59)
  if (t > '00:15:59' && t <= '08:15:59') return 'ทันเวลา';

  // 2. เวรบ่าย (15:30:00 - 16:15:59)
  if (t >= '15:30:00' && t <= '16:15:59') return 'ทันเวลา';

  // นอกเหนือจากนี้ถือว่าสาย
  return 'มาสาย';
}

let cachedMapping = null;
let cachedAt = 0;

async function loadChecktypeMapping() {
  if (cachedMapping && Date.now() - cachedAt < 60_000) return cachedMapping;
  try {
    const [rows] = await appPool.query('SELECT checktype, is_in, is_out FROM checktype_mapping');
    const map = new Map();
    for (const r of rows) map.set(String(r.checktype), { in: !!r.is_in, out: !!r.is_out });
    if (map.size) {
      cachedMapping = map;
      cachedAt = Date.now();
      return map;
    }
  } catch { /* fallthrough */ }
  cachedMapping = new Map([
    [env.checktype.in, { in: true, out: false }],
    [env.checktype.out, { in: false, out: true }],
  ]);
  cachedAt = Date.now();
  return cachedMapping;
}

/**
 * สร้าง SQL filter ที่ใช้ร่วมกัน
 */
function buildWhere({ start, end, department, keyword }) {
  const where = ['c.REGIST_DATE BETWEEN ? AND ?'];
  const params = [start, end];

  if (department) {
    where.push('p.dprtmcode = ?');
    params.push(department);
  }

  if (keyword) {
    where.push('(p.pcode LIKE ? OR p.fname LIKE ? OR p.lname LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  return { whereSql: where.join(' AND '), params };
}

/**
 * รายงานช่วงวันที่แบบละเอียด
 */
async function getRangeReport(opts) {
  const { start, end, department, keyword, page, limit, sortBy, sortOrder } = opts;

  // whitelist sort
  const sortMap = {
    work_date: 'work_date',
    pcode: 'pcode',
    full_name: 'full_name',
    department_name: 'department_name',
    first_in_time: 'first_in_time',
    last_out_time: 'last_out_time',
    total_scan: 'total_scan',
  };
  const sortCol = sortMap[sortBy] || 'work_date';
  const sortDir = sortOrder === 'asc' ? 'ASC' : 'DESC';

  const { whereSql, params } = buildWhere({ start, end, department, keyword });

  // สำหรับการคำนวณ first_in / last_out ให้ยืดหยุ่นตาม mapping
  const mapping = await loadChecktypeMapping();
  const inTypes = [...mapping.entries()].filter(([, v]) => v.in).map(([k]) => k);
  const outTypes = [...mapping.entries()].filter(([, v]) => v.out).map(([k]) => k);
  const inPlaceholder = inTypes.length ? inTypes.map(() => '?').join(',') : "''";
  const outPlaceholder = outTypes.length ? outTypes.map(() => '?').join(',') : "''";

  const sql = `
    SELECT
      c.REGIST_DATE AS work_date,
      p.pcode,
      CONCAT(IFNULL(p.pname,''), IFNULL(p.fname,''), ' ', IFNULL(p.lname,'')) AS full_name,
      d.dprtmname AS department_name,
      MIN(CASE WHEN c.CHECKTYPE IN (${inPlaceholder}) THEN c.REGIST_TIME END) AS first_in_time,
      MAX(CASE WHEN c.CHECKTYPE IN (${outPlaceholder}) THEN c.REGIST_TIME END) AS last_out_time,
      COUNT(c.id) AS total_scan,
      GROUP_CONCAT(
        CONCAT(c.REGIST_TIME, ' (', c.CHECKTYPE, ')')
        ORDER BY c.REGIST_TIME SEPARATOR ', '
      ) AS scan_details
    FROM psn_checkinout c
    LEFT JOIN p_psn p ON p.pcode = c.PCODE
    LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
    WHERE ${whereSql}
    GROUP BY c.REGIST_DATE, p.pcode, p.pname, p.fname, p.lname, d.dprtmname
    ORDER BY ${sortCol} ${sortDir}, p.fname ASC, p.lname ASC
    LIMIT ? OFFSET ?
  `;

  const countSql = `
    SELECT COUNT(*) AS cnt FROM (
      SELECT c.REGIST_DATE, p.pcode
      FROM psn_checkinout c
      LEFT JOIN p_psn p ON p.pcode = c.PCODE
      LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
      WHERE ${whereSql}
      GROUP BY c.REGIST_DATE, p.pcode
    ) t
  `;

  const offset = (page - 1) * limit;
  const fullParams = [...inTypes, ...outTypes, ...params, limit, offset];
  const [rows] = await hiPool.query(sql, fullParams);
  const [countRows] = await hiPool.query(countSql, params);

    return {
    data: rows.map(r => ({
      ...r,
      status: r.total_scan > 0 ? 'มาทำงาน' : 'ไม่พบข้อมูล',
      punctuality: getPunctualityStatus(r.first_in_time) // 👈 เพิ่มบรรทัดนี้
    })),
    total: Number(countRows[0].cnt),
    page,
    limit,
  };
}

/**
 * รายละเอียดรายบุคคล
 */
async function getEmployeeReport(pcode, start, end) {
  const [emp] = await hiPool.query(
    `SELECT p.pcode, p.pname, p.fname, p.lname, p.dprtmcode,
            d.dprtmname, p.positioncode
       FROM p_psn p
       LEFT JOIN psn_dprtm d ON d.dprtmcode = p.dprtmcode
       WHERE p.pcode = ? LIMIT 1`,
    [pcode]
  );
  if (!emp.length) return null;

  const mapping = await loadChecktypeMapping();
  const inTypes = [...mapping.entries()].filter(([, v]) => v.in).map(([k]) => k);
  const outTypes = [...mapping.entries()].filter(([, v]) => v.out).map(([k]) => k);
  const inPh = inTypes.length ? inTypes.map(() => '?').join(',') : "''";
  const outPh = outTypes.length ? outTypes.map(() => '?').join(',') : "''";

  const [rows] = await hiPool.query(
    `SELECT c.REGIST_DATE AS work_date,
            MIN(CASE WHEN c.CHECKTYPE IN (${inPh}) THEN c.REGIST_TIME END) AS first_in_time,
            MAX(CASE WHEN c.CHECKTYPE IN (${outPh}) THEN c.REGIST_TIME END) AS last_out_time,
            COUNT(c.id) AS total_scan,
            GROUP_CONCAT(CONCAT(c.REGIST_TIME, ' (', c.CHECKTYPE, ')') ORDER BY c.REGIST_TIME SEPARATOR ', ') AS scan_details
       FROM psn_checkinout c
      WHERE c.PCODE = ? AND c.REGIST_DATE BETWEEN ? AND ?
      GROUP BY c.REGIST_DATE
      ORDER BY c.REGIST_DATE DESC`,
    [...inTypes, ...outTypes, pcode, start, end]
  );

  return { 
    employee: emp[0], 
    daily: rows.map(r => ({
      ...r,
      punctuality: getPunctualityStatus(r.first_in_time) // 👈 เพิ่มบรรทัดนี้
    })) 
  };
}

module.exports = { getRangeReport, getEmployeeReport, loadChecktypeMapping };
