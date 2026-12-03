// routes/departments.js
'use strict';
const router = require('express').Router();
const { getDepartments } = require('../controllers/masterController');
const { authRequired } = require('../middleware/auth');
router.get('/', authRequired, getDepartments);
module.exports = router;