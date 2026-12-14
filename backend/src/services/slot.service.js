const slotRepo = require('../repositories/slot.repository');
const { ValidationError } = require('../middleware/errorHandler');

const toIntOrNull = (value, field) => {
  if (value === undefined) return null;

  // Express query parameters should be single strings, not arrays or objects.
  // Requiring digits also rejects values such as "1.5", "+1", and whitespace.
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new ValidationError(`${field} must be a positive integer`);
  }

  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new ValidationError(`${field} must be a positive integer`);
  }

  return number;
};

const toDateOrNull = (value) => {
  if (value === undefined) return null;

  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError('date must be a valid date in the format YYYY-MM-DD');
  }

  // Date.parse alone normalizes some impossible dates (for example, February 31).
  // Round-tripping the UTC date verifies that the supplied calendar date exists.
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== value) {
    throw new ValidationError('date must be a valid date in the format YYYY-MM-DD');
  }

  return value;
};

const getOpenSlots = async (query) => {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    throw new ValidationError('Invalid query parameters');
  }

  return slotRepo.findOpen({
    serviceId: toIntOrNull(query.serviceId, 'serviceId'),
    staffId: toIntOrNull(query.staffId, 'staffId'),
    date: toDateOrNull(query.date),
  });
};

module.exports = { getOpenSlots };
