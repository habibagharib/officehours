const router = require('express').Router();

const bookingController = require('../controllers/booking.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const { requireBookingOwner } = require('../middleware/ownership.middleware');

const validateBookingId = (req, res, next) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
    return res.status(400).json({
      error: 'Invalid booking ID'
    });
  }

  next();
};

// Create booking - Students only
router.post(
  '/',
  requireAuth,
  requireRole('STUDENT'),
  bookingController.create
);

// Retrieve all student bookings
router.get(
  '/',
  requireAuth,
  requireRole('STUDENT'),
  bookingController.getAll
);

// Retrieve bookings assigned to the authenticated staff member (must precede /:id)
router.get(
  '/staff',
  requireAuth,
  requireRole('STAFF'),
  bookingController.getStaffBookings
);

// Retrieve individual booking
router.get(
  '/:id',
  requireAuth,
  requireRole('STUDENT'),
  validateBookingId,
  requireBookingOwner,
  bookingController.getById
);

// Confirm booking - Assigned staff only
router.patch(
  '/:id/confirm',
  requireAuth,
  requireRole('STAFF'),
  validateBookingId,
  bookingController.confirm
);

// Cancel booking - Student owner only (PATCH + DELETE alias for Milestone 1 compatibility)
const cancelMiddlewares = [
  requireAuth,
  requireRole('STUDENT'),
  validateBookingId,
  requireBookingOwner,
  bookingController.cancel
];

router.patch('/:id/cancel', ...cancelMiddlewares);
router.delete('/:id', ...cancelMiddlewares);

// Complete booking - Assigned staff only
router.patch(
  '/:id/complete',
  requireAuth,
  requireRole('STAFF'),
  validateBookingId,
  bookingController.complete
);

module.exports = router;
