const { Pool } = require('pg');
require('dotenv').config();

// This pool connects ONLY to this company's own database
// The DATABASE_URL in .env is company-specific
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

module.exports = pool;
