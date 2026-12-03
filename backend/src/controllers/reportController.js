'use strict';
const ExcelJS = require('exceljs');
const Joi = require('joi');
const { getRangeReport, getEmployeeReport } = require('../services/reportService');
const { monthRange, yearRange, isValidYmd, toDateStr } = require('../utils/dateHelpers');
const { logAudit } = require('../services/auditService');

const commonQuery = Joi.object({
  department: Joi.string().allow('', null),
  keyword: Joi.string().allow('', null),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(500).default(50),
  sort_by: Joi.string().allow('', null),
  sort_order: Joi.string().valid('asc', 'desc').default('desc'),
});

function resolveRange(type, q) {
  if (type === 'daily') {
    if (!isValidYmd(q.date)) throw Object.assign(new Error('date ต้องเป็น YYYY-MM-DD'), { status: 400, expose: true });
    return { start: q.date, end: q.date };
  }
  if (type === 'range') {
    if (!isValidYmd(q.start_date) || !isValidYmd(q.end_date)) {
      throw Object.assign(new Error('start_date/end_date ไม่ถูกต้อง'), { status: 400, expose: true });
    }
    if (q.start_date > q.end_date) {
      throw Object.assign(new Error('start_date ต้อง <= end_date'), { status: 400, expose: true });
    }
    return { start: q.start_date, end: q.end_date };
  }
  if (type === 'monthly') {
    if (!q.year || !q.month) throw Object.assign(new Error('ต้องระบุ year และ month'), { status: 400, expose: true });
    return monthRange(q.year, q.month);
  }
  if (type === 'yearly') {
    if (!q.year) throw Object.assign(new Error('ต้องระบุ year'), { status: 400, expose: true });
    return yearRange(q.year);
  }
  throw Object.assign(new Error('ประเภทรายงานไม่ถูกต้อง'), { status: 400, expose: true });
}

async function runReport(type, req, res, next) {
  try {
    const { value: q, error } = commonQuery.validate(req.query, { stripUnknown: true, convert: true });
    if (error) return res.status(400).json({ error: error.details[0].message });

    const { start, end } = resolveRange(type, req.query);
    const result = await getRangeReport({
      start, end,
      department: q.department || null,
      keyword: q.keyword || null,
      page: q.page,
      limit: q.limit,
      sortBy: q.sort_by,
      sortOrder: q.sort_order,
    });
    res.json({ ...result, range: { start, end } });
  } catch (e) { next(e); }
}

const daily = (req, res, next) => runReport('daily', req, res, next);
const range = (req, res, next) => runReport('range', req, res, next);
const monthly = (req, res, next) => runReport('monthly', req, res, next);
const yearly = (req, res, next) => runReport('yearly', req, res, next);

async function employeeReport(req, res, next) {
  try {
    const { pcode } = req.params;
    const { start_date, end_date } = req.query;
    if (!isValidYmd(start_date) || !isValidYmd(end_date)) {
      return res.status(400).json({ error: 'start_date/end_date ไม่ถูกต้อง' });
    }
    const result = await getEmployeeReport(pcode, start_date, end_date);
    if (!result) return res.status(404).json({ error: 'ไม่พบเจ้าหน้าที่' });
    res.json(result);
  } catch (e) { next(e); }
}

async function getExportRows(req) {
  const { value: q } = commonQuery.validate(req.query, { stripUnknown: true, convert: true });
  const { start, end } = resolveRange(req.query.report_type || 'range', req.query);
  const result = await getRangeReport({
    start, end,
    department: q.department || null,
    keyword: q.keyword || null,
    page: 1, limit: 100000,
    sortBy: q.sort_by, sortOrder: q.sort_order,
  });
  return { rows: result.data, start, end };
}

async function exportCsv(req, res, next) {
  try {
    const { rows, start, end } = await getExportRows(req);
    const headers = ['วันที่', 'รหัสเจ้าหน้าที่', 'ชื่อ-นามสกุล', 'แผนก', 'เวลาเข้าแรก', 'เวลาออกล่าสุด', 'จำนวนครั้ง', 'สถานะเวลา', 'รายละเอียด', 'สถานะ'];
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(esc).join(',')];
    for (const r of rows) {
      lines.push([
        r.work_date, r.pcode, r.full_name, r.department_name,
        r.first_in_time || '', r.last_out_time || '', r.total_scan,
        r.punctuality || '', // 👈 เพิ่มบรรทัดนี้
        r.scan_details || '', r.status,
      ].map(esc).join(','));
    }
    const csv = '\uFEFF' + lines.join('\r\n');
    await logAudit({ username: req.user.username, action: 'EXPORT_CSV', detail: { start, end }, req });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_${start}_${end}.csv"`);
    res.send(csv);
  } catch (e) { next(e); }
}

async function exportExcel(req, res, next) {
  try {
    const { rows, start, end } = await getExportRows(req);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Attendance');
        ws.columns = [
      { header: 'วันที่', key: 'work_date', width: 14 },
      { header: 'รหัสเจ้าหน้าที่', key: 'pcode', width: 14 },
      { header: 'ชื่อ-นามสกุล', key: 'full_name', width: 30 },
      { header: 'แผนก', key: 'department_name', width: 26 },
      { header: 'เวลาเข้าแรก', key: 'first_in_time', width: 14 },
      { header: 'เวลาออกล่าสุด', key: 'last_out_time', width: 14 },
      { header: 'จำนวนครั้ง', key: 'total_scan', width: 12 },
      { header: 'สถานะเวลา', key: 'punctuality', width: 14 }, // 👈 เพิ่มบรรทัดนี้
      { header: 'รายละเอียด', key: 'scan_details', width: 60 },
      { header: 'สถานะ', key: 'status', width: 14 },
    ];
    ws.getRow(1).font = { bold: true };
    rows.forEach(r => ws.addRow(r));
    await logAudit({ username: req.user.username, action: 'EXPORT_EXCEL', detail: { start, end }, req });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_${start}_${end}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (e) { next(e); }
}

module.exports = { daily, range, monthly, yearly, employeeReport, exportCsv, exportExcel };