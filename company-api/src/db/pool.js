const { Pool, types } = require('pg');
require('dotenv').config();

// Return DATE columns (date of birth, joining date, due dates) as plain 'YYYY-MM-DD' strings.
// By default pg turns them into local-time Date objects, which serialise a day early/late
// depending on the server's time zone.
types.setTypeParser(1082, (value) => value);

// This pool connects ONLY to this company's own database
// The DATABASE_URL in .env is company-specific
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

module.exports = pool;
