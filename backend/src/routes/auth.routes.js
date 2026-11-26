const router = require('express').Router();
const authController = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');

router.post('/login', authController.login);

router.get('/admin', requireAuth, requireRole('ADMIN'), (req, res) => {
  res.status(200).json({ message: 'Admin access granted' });
});

module.exports = router;