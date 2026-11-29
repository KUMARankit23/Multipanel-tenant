// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use control-api/run-migrations.js for schema changes and create-super-admin.js for the first admin.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/setup.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/setup.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Run ONCE as postgres superuser to create the control database.
 * Usage: node src/db/setup.js
 * Requires: PG_SUPERUSER_URL=postgres://postgres:password@localhost:5432/postgres
 */
require('dotenv').config();
const { Client } = require('pg');

async function setup() {
  const client = new Client({
    connectionString: process.env.PG_SUPERUSER_URL || 'postgres://postgres:password@localhost:5432/postgres'
  });
  await client.connect();

  try {
    await client.query(`CREATE DATABASE control_db`);
    console.log('✓ control_db created');
  } catch (e) {
    if (e.code === '42P04') console.log('  control_db already exists');
    else throw e;
  }

  await client.end();
  console.log('Done. Now run: node src/db/migrate.js');
}

setup().catch(err => { console.error(err); process.exit(1); });
