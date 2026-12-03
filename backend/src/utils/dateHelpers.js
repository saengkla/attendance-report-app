'use strict';
const pad = n => String(n).padStart(2, '0');

function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isValidYmd(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00');
  return !isNaN(d.getTime());
}

function monthRange(year, month) {
  const y = Number(year), m = Number(month);
  const start = `${y}-${pad(m)}-01`;
  const end = toDateStr(new Date(y, m, 0)); // last day
  return { start, end };
}

function yearRange(year) {
  const y = Number(year);
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

module.exports = { toDateStr, isValidYmd, monthRange, yearRange };