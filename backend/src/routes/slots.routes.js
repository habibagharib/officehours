const router = require('express').Router();
const slotController = require('../controllers/slot.controller');
const { requireAuth } = require('../middleware/auth.middleware');

router.get('/', requireAuth, slotController.list);

module.exports = router;