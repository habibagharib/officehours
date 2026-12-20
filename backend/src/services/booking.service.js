const bookingRepo = require('../repositories/booking.repository');
const { emitBookingStatusChanged } = require('../events/bookingEvents');

const {
  ValidationError,
  ForbiddenError,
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

const notifyBookingChange = (booking) => {
  emitBookingStatusChanged({
    userId: booking.user_id,
    bookingId: booking.id,
    status: booking.status
  });
  return booking;
};

const transitionStaffBooking = async (bookingId, staffId, targetStatus, persistUpdate) => {
  validateId(bookingId, 'bookingId');

  const booking = await bookingRepo.findBookingById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  // BR4: Staff may manage only bookings on slots assigned to them.
  if (
    staffId != null &&
    booking.assigned_staff_id != null &&
    Number(booking.assigned_staff_id) !== Number(staffId)
  ) {
    throw new ForbiddenError('You can only manage bookings for your own slots');
  }

  validateTransition(booking.status, targetStatus);

  const updatedBooking = await persistUpdate(bookingId);
  if (!updatedBooking) {
    throw new ConflictError('Booking status has changed');
  }

  return notifyBookingChange(updatedBooking);
};

// Create a booking
const createBooking = async (userId, slotId) => {
  validateId(slotId, 'slotId');
  validateId(userId, 'userId');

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
    const booking = await bookingRepo.createBooking(userId, slotId);

    if (!booking) {
      throw new ConflictError('Slot is no longer available');
    }

    return notifyBookingChange(booking);
  } catch (err) {
    if (
      err.code === '23505' &&
      err.constraint === 'one_active_booking_per_slot'
    ) {
      throw new ConflictError('Slot is already booked');
    }

    throw err;
  }
};

// Confirm a booking
const confirmBooking = (bookingId, staffId = null) =>
  transitionStaffBooking(bookingId, staffId, 'CONFIRMED', bookingRepo.confirmBooking);

// Cancel a booking
const cancelBooking = async (bookingId, userId) => {
  validateId(bookingId, 'bookingId');
  validateId(userId, 'userId');
  
  const booking = await bookingRepo.findBookingById(bookingId);

  if (!booking || booking.user_id !== userId) {
    throw new NotFoundError('Booking not found');
  }

  validateTransition(booking.status, 'CANCELLED');

  const cancelledBooking = await bookingRepo.cancelBooking(bookingId, userId);

  if (!cancelledBooking) {
    throw new ConflictError('Booking status has changed');
  }

  return notifyBookingChange(cancelledBooking);
};

// Complete a booking
const completeBooking = (bookingId, staffId = null) =>
  transitionStaffBooking(bookingId, staffId, 'COMPLETED', bookingRepo.completeBooking);

const getBookings = async (userId) => {
  validateId(userId, 'userId');

  return bookingRepo.findBookingsByUserId(userId);
};

const getStaffBookings = async (staffId) => {
  validateId(staffId, 'staffId');

  return bookingRepo.findBookingsByStaffId(staffId);
};

const getBookingById = async (bookingId, userId) => {
  validateId(bookingId, 'bookingId');
  validateId(userId, 'userId');

  const booking = await bookingRepo.findBookingByIdAndUserId(bookingId, userId);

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
  getStaffBookings,
  getBookingById
};
