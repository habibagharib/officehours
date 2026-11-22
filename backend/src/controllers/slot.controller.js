const slotService = require('../services/slot.service');

exports.list = async (req, res, next) => {
  try {
    res.json(await slotService.getOpenSlots(req.query));
  } catch (err) {
    next(err);
  }
};