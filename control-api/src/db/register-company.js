// Registers an EXISTING, already-running company environment with the control plane, so the
// Super Admin can see its health and aggregate figures and suspend/resume it. Use this for
// companies set up before provisioning existed (e.g. the development companies 1-4). New
// companies should be created from the Super Admin portal instead.
//
//   node src/db/register-company.js ../company-api/.env.company1 [--domain alpha.example.com]
//
// Reads COMPANY_ID, COMPANY_NAME, COMPANY_DOMAIN, PORT and DATABASE_URL from the company's env file.
// Only the database NAME is stored here — never its password or the company's JWT secret.
// Re-running for the same company updates its row instead of creating a second one.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const pool = require('./pool');

function die(msg) { console.error(msg); process.exit(1); }

(async () => {
  const file = process.argv[2];
  if (!file) die('Usage: node src/db/register-company.js <path to company env file> [--domain host]');
  const envPath = path.resolve(file);
  if (!fs.existsSync(envPath)) die(`Env file not found: ${envPath}`);
  const env = dotenv.parse(fs.readFileSync(envPath));

  const key = env.COMPANY_ID;
  const name = (env.COMPANY_NAME || '').trim();
  const port = parseInt(env.PORT, 10);
  if (!key || !/^[A-Za-z0-9_-]{1,50}$/.test(key)) die('COMPANY_ID missing or invalid in the env file');
  if (name.length < 2) die('COMPANY_NAME missing in the env file');
  if (!port) die('PORT missing in the env file');

  let dbName, dbUser;
  try { const u = new URL(env.DATABASE_URL); dbName = u.pathname.slice(1); dbUser = decodeURIComponent(u.username); }
  catch { die('DATABASE_URL missing or invalid in the env file'); }

  const flag = process.argv.indexOf('--domain');
  const domainArg = flag > -1 ? process.argv[flag + 1] : null;
  const envDomain = env.COMPANY_DOMAIN && env.COMPANY_DOMAIN !== 'localhost' ? env.COMPANY_DOMAIN : null;
  const domain = (domainArg || envDomain || `${key.replace(/_/g, '-')}.local`).toLowerCase();
  const host = process.env.COMPANY_API_HOST || 'localhost';
  const apiUrl = `http://${host}:${port}`;

  const existing = (await pool.query('SELECT id FROM companies WHERE company_key = $1 OR db_name = $2', [key, dbName])).rows[0];
  let id;
  if (existing) {
    id = existing.id;
    await pool.query(
      `UPDATE companies SET name = $2, domain = $3, company_key = $4, db_name = $5, db_user = $6, api_url = $7, api_port = $8,
              env_file = $9, provisioning_status = 'complete', provisioning_error = NULL, updated_at = NOW()
        WHERE id = $1`, [id, name, domain, key, dbName, dbUser, apiUrl, port, path.basename(envPath)]);
    console.log(`Updated ${name} (${key}) -> ${apiUrl}`);
  } else {
    const r = await pool.query(
      `INSERT INTO companies (name, domain, db_name, db_user, status, company_key, api_url, api_port, env_file,
                              provisioning_status, provisioned_at)
       VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8, 'complete', NOW()) RETURNING id`,
      [name, domain, dbName, dbUser, key, apiUrl, port, path.basename(envPath)]);
    id = r.rows[0].id;
    console.log(`Registered ${name} (${key}) -> ${apiUrl}`);
  }
  await pool.query(
    'INSERT INTO control_audit_log (action, target_company_id, detail) VALUES ($1, $2, $3)',
    ['COMPANY_REGISTERED_CLI', id, JSON.stringify({ company_key: key, api_url: apiUrl, via: 'register-company' })]);
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });
