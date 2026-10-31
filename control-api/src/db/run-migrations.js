// Applies src/db/control-migrations/*.sql to control_db (each file in its own transaction,
// recorded in schema_migrations). Safe to re-run.   node src/db/run-migrations.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('./pool');

const DIR = path.join(__dirname, 'control-migrations');

(async () => {
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
    for (const file of fs.readdirSync(DIR).filter(f => f.endsWith('.sql')).sort()) {
      if (done.has(file)) { console.log(`skip    ${file}`); continue; }
      try {
        await client.query('BEGIN');
        await client.query(fs.readFileSync(path.join(DIR, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`${file} failed and was rolled back: ${err.message}`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
})().catch(err => { console.error(err.message); process.exit(1); });
