// routes/dashboard.js
'use strict';
const router = require('express').Router();
const { getStats } = require('../controllers/dashboardController');
const { authRequired } = require('../middleware/auth');
router.get('/stats', authRequired, getStats);
module.exports = router;