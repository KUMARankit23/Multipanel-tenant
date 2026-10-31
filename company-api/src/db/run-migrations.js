// Applies src/db/company-migrations/*.sql (excluding *.down.sql) to company databases.
//
//   node src/db/run-migrations.js                       # every .env.company* file
//   node src/db/run-migrations.js .env.company2         # specific env files
//   MIGRATE_DATABASE_URL=postgres://... node src/db/run-migrations.js .env.company2
//
// Each migration runs in its own transaction and is recorded in schema_migrations,
// so re-running is safe. MIGRATE_DATABASE_URL overrides DATABASE_URL (e.g. to use a
// superuser when the app user does not own the tables).
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const dotenv = require('dotenv');

const ROOT = path.join(__dirname, '..', '..');
const MIGRATIONS_DIR = path.join(__dirname, 'company-migrations');

function listMigrations() {
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql'))
    .sort();
}

function listEnvFiles(args) {
  if (args.length) return args;
  return fs.readdirSync(ROOT).filter(f => /^\.env\.company[A-Za-z0-9_-]+$/.test(f)).sort();
}

async function migrate(envFile) {
  const env = dotenv.parse(fs.readFileSync(path.join(ROOT, envFile)));
  const url = process.env.MIGRATE_DATABASE_URL || env.DATABASE_URL;
  if (!url) throw new Error(`${envFile}: no DATABASE_URL`);

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));

    for (const file of listMigrations()) {
      if (done.has(file)) { console.log(`[${envFile}] skip   ${file}`); continue; }
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`[${envFile}] applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`${envFile}: ${file} failed and was rolled back: ${err.message}`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

(async () => {
  let failed = false;
  for (const envFile of listEnvFiles(process.argv.slice(2))) {
    try { await migrate(envFile); }
    catch (err) { failed = true; console.error(err.message); }
  }
  process.exit(failed ? 1 : 0);
})();
