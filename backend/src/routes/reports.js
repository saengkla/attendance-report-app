// routes/reports.js
'use strict';
const router = require('express').Router();
const c = require('../controllers/reportController');
const { authRequired } = require('../middleware/auth');

router.get('/daily', authRequired, c.daily);
router.get('/range', authRequired, c.range);
router.get('/monthly', authRequired, c.monthly);
router.get('/yearly', authRequired, c.yearly);
router.get('/employee/:pcode', authRequired, c.employeeReport);
router.get('/export/csv', authRequired, c.exportCsv);
router.get('/export/excel', authRequired, c.exportExcel);

module.exports = router;