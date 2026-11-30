
const {
  ConflictError
} = require('../middleware/errorHandler');

const ALLOWED_TRANSITIONS = Object.freeze({
  PENDING: Object.freeze([
    'CONFIRMED',
    'CANCELLED'
  ]),

  CONFIRMED: Object.freeze([
    'COMPLETED',
    'CANCELLED'
  ]),

  CANCELLED: Object.freeze([]),

  COMPLETED: Object.freeze([])
});

const isValidTransition = (currentStatus, newStatus) => {
  if (
    !Object.prototype.hasOwnProperty.call(
      ALLOWED_TRANSITIONS,
      currentStatus
    )
  ) {
    return false;
  }

  return ALLOWED_TRANSITIONS[currentStatus].includes(
    newStatus
  );
};

const validateTransition = (currentStatus, newStatus) => {
  if (!isValidTransition(currentStatus, newStatus)) {
    throw new ConflictError(
      `Invalid booking status transition: ${currentStatus} -> ${newStatus}`
    );
  }
};

module.exports = {
  ALLOWED_TRANSITIONS,
  isValidTransition,
  validateTransition
};
