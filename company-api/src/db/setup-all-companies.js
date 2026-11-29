// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/setup-all-companies.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/setup-all-companies.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Run this ONCE as a postgres superuser to create all four company databases.
 * Usage: node src/db/setup-all-companies.js
 *
 * Requires env var: PG_SUPERUSER_URL=postgres://postgres:password@localhost:5432/postgres
 */
require('dotenv').config({ path: '.env.company1' });
const { Client } = require('pg');

const COMPANIES = [
  { db: 'co1_db', user: 'co1_user', pass: 'co1_pass' },
  { db: 'co2_db', user: 'co2_user', pass: 'co2_pass' },
  { db: 'co3_db', user: 'co3_user', pass: 'co3_pass' },
  { db: 'co4_db', user: 'co4_user', pass: 'co4_pass' },
];

async function setup() {
  const client = new Client({
    connectionString: process.env.PG_SUPERUSER_URL || 'postgres://postgres:password@localhost:5432/postgres'
  });
  await client.connect();

  for (const c of COMPANIES) {
    try {
      await client.query(`CREATE USER ${c.user} WITH PASSWORD '${c.pass}'`);
      console.log(`✓ User created: ${c.user}`);
    } catch (e) {
      if (e.code === '42710') console.log(`  User already exists: ${c.user}`);
      else throw e;
    }
    try {
      await client.query(`CREATE DATABASE ${c.db} OWNER ${c.user}`);
      console.log(`✓ Database created: ${c.db}`);
    } catch (e) {
      if (e.code === '42P04') console.log(`  Database already exists: ${c.db}`);
      else throw e;
    }
    await client.query(`GRANT ALL PRIVILEGES ON DATABASE ${c.db} TO ${c.user}`);
    console.log(`✓ Privileges granted: ${c.user} → ${c.db}`);
  }

  await client.end();
  console.log('\nAll company databases ready. Now run migrations for each company.');
}

setup().catch(err => { console.error(err); process.exit(1); });
