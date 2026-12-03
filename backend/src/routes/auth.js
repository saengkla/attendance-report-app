// routes/auth.js
'use strict';
const router = require('express').Router();
const c = require('../controllers/authController');
const { authRequired } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');

router.post('/login', loginLimiter, c.login);
router.post('/verify-2fa', loginLimiter, c.verify2FA);
router.post('/setup-2fa', loginLimiter, c.confirmSetup2FA);   // ยืนยัน setup
router.post('/confirm-2fa', loginLimiter, c.confirmSetup2FA); // alias
router.post('/recovery-code', loginLimiter, c.useRecoveryCode);
router.post('/reset-2fa', authRequired, c.reset2FA);
router.post('/logout', authRequired, c.logout);
router.get('/me', authRequired, c.me);

module.exports = router;