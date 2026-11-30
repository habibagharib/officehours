
const bookingRepo = require('../repositories/booking.repository');

const {
  ValidationError,
  NotFoundError,
  ConflictError
} = require('../middleware/errorHandler');

const {
  validateTransition
} = require('../utils/bookingTransitions');

// Shared ID validation
const validateId = (id, fieldName) => {
  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    id > 2147483647
  ) {
    throw new ValidationError(
      `${fieldName} must be a positive integer`
    );
  }
};

// Create a booking
const createBooking = async (userId, slotId) => {
  validateId(slotId, 'slotId');

  const slot = await bookingRepo.findSlotById(slotId);

  if (!slot) {
    throw new NotFoundError('Slot not found');
  }

  if (!slot.active) {
    throw new ConflictError('Service is inactive');
  }

  if (!slot.is_future) {
    throw new ConflictError('Slot has already started');
  }

  try {
    const booking = await bookingRepo.createBooking(
      userId,
      slotId
    );

    if (!booking) {
      throw new ConflictError(
        'Slot is no longer available'
      );
    }

    return booking;

  } catch (err) {
    if (
      err.code === '23505' &&
      err.constraint === 'one_active_booking_per_slot'
    ) {
      throw new ConflictError(
        'Slot is already booked'
      );
    }

    throw err;
  }
};

// Confirm a booking
const confirmBooking = async (bookingId) => {
  validateId(bookingId, 'bookingId');

  const booking = await bookingRepo.findBookingById(
    bookingId
  );

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  // Centralized transition validation
  validateTransition(
    booking.status,
    'CONFIRMED'
  );

  const updatedBooking = await bookingRepo.confirmBooking(
    bookingId
  );

  if (!updatedBooking) {
    throw new ConflictError(
      'Booking status has changed'
    );
  }

  return updatedBooking;
};

// Cancel a booking
const cancelBooking = async (bookingId, userId) => {
  validateId(bookingId, 'bookingId');

  const booking = await bookingRepo.findBookingById(
    bookingId
  );

  if (!booking || booking.user_id !== userId) {
    throw new NotFoundError('Booking not found');
  }

  // Centralized transition validation
  validateTransition(
    booking.status,
    'CANCELLED'
  );

  const cancelledBooking = await bookingRepo.cancelBooking(
    bookingId,
    userId
  );

  if (!cancelledBooking) {
    throw new ConflictError(
      'Booking status has changed'
    );
  }

  return cancelledBooking;
};

// Complete a booking
const completeBooking = async (bookingId) => {
  validateId(bookingId, 'bookingId');

  const booking = await bookingRepo.findBookingById(
    bookingId
  );

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  // Centralized transition validation
  validateTransition(
    booking.status,
    'COMPLETED'
  );

  const completedBooking = await bookingRepo.completeBooking(
    bookingId
  );

  if (!completedBooking) {
    throw new ConflictError(
      'Booking status has changed'
    );
  }

  return completedBooking;
};

const getBookings = async (userId) => {
  validateId(userId, 'userId');

  return await bookingRepo.findBookingsByUserId(
    userId
  );
};

const getBookingById = async (bookingId, userId) => {
  validateId(bookingId, 'bookingId');
  validateId(userId, 'userId');

  const booking = await bookingRepo.findBookingByIdAndUserId(
    bookingId,
    userId
  );

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  return booking;
};

module.exports = {
  createBooking,
  confirmBooking,
  cancelBooking,
  completeBooking,
  getBookings,
  getBookingById
};