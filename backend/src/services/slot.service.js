const slotRepo = require('../repositories/slot.repository');
const { ValidationError } = require('../middleware/errorHandler');

const toIntOrNull = (value, field) => {
  if (value === undefined) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ValidationError(`${field} must be a positive integer`);
  }
  return n;
};

const toDateOrNull = (value) => {
  if (value === undefined) return null;
  const looksLikeDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!looksLikeDate || Number.isNaN(Date.parse(value))) {
    throw new ValidationError('date must be in the format YYYY-MM-DD');
  }
  return value;
};

const getOpenSlots = (query) =>
  slotRepo.findOpen({
    serviceId: toIntOrNull(query.serviceId, 'serviceId'),
    staffId: toIntOrNull(query.staffId, 'staffId'),
    date: toDateOrNull(query.date),
  });

module.exports = { getOpenSlots };