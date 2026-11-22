const pool = require('../config/db');

const findActive = () =>
  pool
    .query(
      `SELECT id,
              name,
              duration_minutes AS "durationMinutes",
              base_price AS "basePrice",
              active
       FROM services
       WHERE active = true
       ORDER BY name`
    )
    .then((result) => result.rows);

module.exports = { findActive };