const serviceRepo = require('../repositories/service.repository');

const getActiveServices = () => serviceRepo.findActive();

module.exports = { getActiveServices };