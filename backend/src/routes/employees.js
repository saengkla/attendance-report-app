// routes/employees.js
'use strict';
const router = require('express').Router();
const { getEmployees, getEmployeeByPcode } = require('../controllers/masterController');
const { authRequired } = require('../middleware/auth');
router.get('/', authRequired, getEmployees);
router.get('/:pcode', authRequired, getEmployeeByPcode);
module.exports = router;