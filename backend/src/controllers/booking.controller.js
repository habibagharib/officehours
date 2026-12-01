const bookingService = require('../services/booking.service');

const create = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const slotId = req.body?.slotId;

    const booking = await bookingService.createBooking(userId, slotId);

    return res.status(201).json(booking);
  } catch (err) {
    next(err);
  }
};

const confirm = async (req, res, next) => {
  try {
    const bookingId = Number(req.params.id);
    const staffId = req.user.id;

    const booking = await bookingService.confirmBooking(bookingId, staffId);

    return res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
};

const cancel = async (req, res, next) => {
  try {
    const bookingId = Number(req.params.id);
    const userId = req.user.id;

    const booking = await bookingService.cancelBooking(bookingId, userId);

    return res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
};

const complete = async (req, res, next) => {
  try {
    const bookingId = Number(req.params.id);
    const staffId = req.user.id;

    const booking = await bookingService.completeBooking(bookingId, staffId);

    return res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
};

const getAll = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const bookings = await bookingService.getBookings(userId);

    return res.status(200).json(bookings);
  } catch (err) {
    next(err);
  }
};

const getStaffBookings = async (req, res, next) => {
  try {
    const staffId = req.user.id;

    const bookings = await bookingService.getStaffBookings(staffId);

    return res.status(200).json(bookings);
  } catch (err) {
    next(err);
  }
};

const getById = async (req, res, next) => {
  try {
    const bookingId = Number(req.params.id);
    const userId = req.user.id;

    const booking = await bookingService.getBookingById(bookingId, userId);

    return res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  create,
  confirm,
  cancel,
  complete,
  getAll,
  getStaffBookings,
  getById
};
