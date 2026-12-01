
const pool = require('../config/db');

const findSlotById = async (slotId) => {
  const result = await pool.query(
    `SELECT s.id,
            sv.active,
            s.starts_at > now() AS is_future
     FROM availability_slots s
     JOIN services sv ON sv.id = s.service_id
     WHERE s.id = $1`,
    [slotId]
  );

  return result.rows[0];
};

const createBooking = async (userId, slotId) => {
  const result = await pool.query(
    `INSERT INTO bookings (user_id, slot_id, status, price)
     SELECT $1, s.id, 'PENDING', sv.base_price
     FROM availability_slots s
     JOIN services sv ON sv.id = s.service_id
     WHERE s.id = $2
       AND sv.active = true
       AND s.starts_at > now()
     RETURNING *`,
    [userId, slotId]
  );

  return result.rows[0];
};

const findBookingById = async (bookingId) => {
  const result = await pool.query(
    `SELECT b.*,
            s.assigned_staff_id
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     WHERE b.id = $1`,
    [bookingId]
  );

  return result.rows[0];
};

const confirmBooking = async (bookingId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = 'CONFIRMED'
     WHERE id = $1
       AND status = 'PENDING'
     RETURNING *`,
    [bookingId]
  );

  return result.rows[0];
};

const cancelBooking = async (bookingId, userId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = 'CANCELLED'
     WHERE id = $1
       AND user_id = $2
       AND status IN ('PENDING', 'CONFIRMED')
     RETURNING *`,
    [bookingId, userId]
  );

  return result.rows[0];
};

const completeBooking = async (bookingId) => {
  const result = await pool.query(
    `UPDATE bookings
     SET status = 'COMPLETED'
     WHERE id = $1
       AND status = 'CONFIRMED'
     RETURNING *`,
    [bookingId]
  );

  return result.rows[0];
};

const STUDENT_BOOKING_QUERY = `
  SELECT b.*,
         sv.name AS "serviceName",
         u.name AS "staffName",
         s.starts_at AS "startsAt",
         s.ends_at AS "endsAt"
  FROM bookings b
  JOIN availability_slots s ON s.id = b.slot_id
  JOIN services sv ON sv.id = s.service_id
  JOIN users u ON u.id = s.assigned_staff_id
`;

const findBookingsByUserId = async (userId) => {
  const result = await pool.query(
    `${STUDENT_BOOKING_QUERY}
     WHERE b.user_id = $1
     ORDER BY b.created_at DESC, b.id DESC`,
    [userId]
  );

  return result.rows;
};

const findBookingsByStaffId = async (staffId) => {
  const result = await pool.query(
    `SELECT b.*,
            sv.name AS "serviceName",
            stu.name AS "studentName",
            stu.email AS "studentEmail",
            s.starts_at AS "startsAt",
            s.ends_at AS "endsAt"
     FROM bookings b
     JOIN availability_slots s ON s.id = b.slot_id
     JOIN services sv ON sv.id = s.service_id
     JOIN users stu ON stu.id = b.user_id
     WHERE s.assigned_staff_id = $1
     ORDER BY s.starts_at ASC, b.id DESC`,
    [staffId]
  );

  return result.rows;
};

const findBookingByIdAndUserId = async (bookingId, userId) => {
  const result = await pool.query(
    `${STUDENT_BOOKING_QUERY}
     WHERE b.id = $1 AND b.user_id = $2`,
    [bookingId, userId]
  );

  return result.rows[0];
};

module.exports = {
  findSlotById,
  createBooking,
  findBookingById,
  confirmBooking,
  cancelBooking,
  completeBooking,
  findBookingsByUserId,
  findBookingsByStaffId,
  findBookingByIdAndUserId
};
