const router = require('express').Router();
const slotController = require('../controllers/slot.controller');

// SA will add the requireAuth middleware here once login exists
router.get('/', slotController.list);

module.exports = router;