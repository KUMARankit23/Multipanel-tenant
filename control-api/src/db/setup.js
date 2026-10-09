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
