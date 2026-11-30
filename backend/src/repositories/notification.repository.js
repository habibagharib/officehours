const pool = require('../config/db');

const NOTIFICATION_COLUMNS = `
  id,
  user_id AS "userId",
  booking_id AS "bookingId",
  status,
  message,
  is_read AS "isRead",
  created_at AS "createdAt"
`;

/**
 * Persists a notification once per (booking_id, status) pair.
 * Returns null if the notification was already recorded (idempotent insert).
 */
const createIdempotent = async ({ userId, bookingId, status, message }) => {
  const result = await pool.query(
    `INSERT INTO notifications (user_id, booking_id, status, message)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (booking_id, status) DO NOTHING
     RETURNING ${NOTIFICATION_COLUMNS}`,
    [userId, bookingId, status, message]
  );

  return result.rows[0] || null;
};

const findByUserId = async (userId) => {
  const result = await pool.query(
    `SELECT ${NOTIFICATION_COLUMNS}
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );

  return result.rows;
};

const findById = async (id) => {
  const result = await pool.query(
    `SELECT ${NOTIFICATION_COLUMNS}
     FROM notifications
     WHERE id = $1`,
    [id]
  );

  return result.rows[0] || null;
};

const markRead = async (id) => {
  const result = await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE id = $1
     RETURNING ${NOTIFICATION_COLUMNS}`,
    [id]
  );

  return result.rows[0] || null;
};

const markAllRead = async (userId) => {
  const result = await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false
     RETURNING id`,
    [userId]
  );

  return result.rowCount;
};

module.exports = {
  createIdempotent,
  findByUserId,
  findById,
  markRead,
  markAllRead,
};
