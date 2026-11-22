const { Pool } = require('pg');
require('dotenv').config();

module.exports = new Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgres://oh:oh@localhost:5432/officehours',
});
