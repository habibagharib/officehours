const { findBookingOwner } = require('../repositories/ownership.repository');

const requireBookingOwner = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required'
      });
    }

    if (req.user.role !== 'STUDENT') {
      return res.status(403).json({
        error: 'Forbidden'
      });
    }

    const bookingId = Number(req.params.id);

    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        error: 'Invalid booking ID'
      });
    }

    const booking = await findBookingOwner(bookingId);

    if (!booking) {
      return res.status(404).json({
        error: 'Booking not found'
      });
    }

    if (booking.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'You can only access your own bookings'
      });
    }

    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { requireBookingOwner };