const catalogService = require('../services/catalog.service');

exports.list = async (req, res, next) => {
  try {
    res.json(await catalogService.getActiveServices());
  } catch (err) {
    next(err);
  }
};