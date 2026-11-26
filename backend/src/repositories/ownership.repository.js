const pool = require('../config/db');

const findBookingOwner = async (bookingId) => {
  const result = await pool.query(
    'SELECT user_id FROM bookings WHERE id = $1',
    [bookingId]
  );

  return result.rows[0] || null;
};

module.exports = { findBookingOwner };