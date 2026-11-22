const pool = require('../config/db');

const findOpen = ({ serviceId = null, staffId = null, date = null }) =>
  pool
    .query(
      `SELECT s.id,
              s.service_id AS "serviceId",
              sv.name AS "serviceName",
              s.assigned_staff_id AS "staffId",
              u.name AS "staffName",
              s.starts_at AS "startsAt",
              s.ends_at AS "endsAt"
       FROM availability_slots s
       JOIN services sv ON sv.id = s.service_id
       JOIN users u ON u.id = s.assigned_staff_id
       WHERE sv.active = true
         AND s.starts_at > now()
         AND NOT EXISTS (
           SELECT 1 FROM bookings b
           WHERE b.slot_id = s.id AND b.status IN ('PENDING', 'CONFIRMED')
         )
         AND ($1::int  IS NULL OR s.service_id = $1)
         AND ($2::int  IS NULL OR s.assigned_staff_id = $2)
         AND ($3::date IS NULL OR (s.starts_at AT TIME ZONE 'UTC')::date = $3)
       ORDER BY s.starts_at`,
      [serviceId, staffId, date]
    )
    .then((result) => result.rows);

module.exports = { findOpen };