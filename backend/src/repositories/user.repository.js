const pool = require('../config/db');

const findByEmail = async (email) => {
  const result = await pool.query(
    'SELECT id, name, email, password_hash, role FROM users WHERE email = $1',
    [email]
  );

  return result.rows[0] || null;
};

module.exports = { findByEmail };