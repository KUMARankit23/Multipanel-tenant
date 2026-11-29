// Company provisioning: creates everything a new corporate partner needs, one recorded,
// idempotent step at a time, and only marks the company `active` once its own API answers.
//
//   allocate -> db_role -> database -> schema -> admin -> config -> verify
//
// - Re-running after a failure continues safely (every step checks before it creates).
// - The company's DB password and JWT secret are written only to its env file in the
//   company-api folder. They are never stored in control_db, logged, or returned.
// - The one-time temporary password for the first Corporate HR account is returned once to
//   the calling Super Admin and is stored only as a bcrypt hash inside the company database.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Client, Pool } = require('pg');
const pool = require('../db/pool');

const COMPANY_API_DIR = path.resolve(process.env.COMPANY_API_DIR || path.join(__dirname, '..', '..', '..', 'company-api'));
const SCHEMA_DIR = path.join(COMPANY_API_DIR, 'src', 'db', 'company-schema');
const MIGRATIONS_DIR = path.join(COMPANY_API_DIR, 'src', 'db', 'company-migrations');
const API_HOST = process.env.COMPANY_API_HOST || 'localhost';
const PORT_START = parseInt(process.env.COMPANY_API_PORT_START, 10) || 5005;
const WEB_ORIGIN = process.env.COMPANY_WEB_ORIGIN || 'http://localhost:3001';
const HEALTH_TIMEOUT_MS = 3000;

class ProvisioningError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

// ---------- helpers ----------
function superuserUrl(database) {
  if (!process.env.PG_SUPERUSER_URL) throw new Error('PG_SUPERUSER_URL is not configured');
  const u = new URL(process.env.PG_SUPERUSER_URL);
  if (database) u.pathname = `/${database}`;
  return u;
}

const superPool = () => new Pool({ connectionString: superuserUrl().href, max: 2 });

function sanitize(err) {
  return String(err?.message || err)
    .replace(/postgres(ql)?:\/\/\S+/gi, '[redacted-url]')
    .replace(/password[^\n]*/gi, 'password [redacted]')
    .replace(/[A-Za-z]:\\[^\s'"]+|\/(?:[\w.-]+\/)+[\w.-]*/g, '[path]')
    .slice(0, 300);
}

function temporaryPassword() {
  for (;;) {
    const pw = crypto.randomBytes(12).toString('base64url');
    if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) return pw;
  }
}

function envValue(v) {
  return `"${String(v).replace(/[\r\n]/g, ' ').replace(/["\\]/g, '')}"`;
}

function readEnvFile(file) {
  try { return require('dotenv').parse(fs.readFileSync(file)); } catch { return null; }
}

function publicCompany(row) {
  return {
    id: row.id, name: row.name, domain: row.domain, status: row.status, admin_email: row.admin_email,
    company_key: row.company_key, api_url: row.api_url, api_port: row.api_port,
    provisioning_status: row.provisioning_status, provisioning_step: row.provisioning_step,
    provisioning_error: row.provisioning_error, provisioning_attempts: row.provisioning_attempts,
    provisioned_at: row.provisioned_at, last_health_at: row.last_health_at,
    last_health_ok: row.last_health_ok, last_health_detail: row.last_health_detail,
    suspension_enforced: row.suspension_enforced, created_at: row.created_at, updated_at: row.updated_at
  };
}

function nextAction(row) {
  switch (row.provisioning_status) {
    case 'failed': return 'Fix the reported problem, then retry provisioning. Completed steps are skipped.';
    case 'awaiting_api':
      return `Start the company API: npm run start:company -- ${row.env_file}   (in company-api/), then re-run verification.`;
    case 'pending': return 'Provisioning has not run yet. Retry provisioning.';
    case 'running': return 'Provisioning is in progress.';
    default: return null;
  }
}

async function setStep(id, step) {
  await pool.query('UPDATE companies SET provisioning_step = $2, updated_at = NOW() WHERE id = $1', [id, step]);
}

// ---------- steps ----------
async function allocatePort(row) {
  if (row.api_port) return row;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const r = await pool.query(
        `UPDATE companies SET api_port = (SELECT GREATEST(COALESCE(MAX(api_port), 0) + 1, $2) FROM companies),
                              api_url = NULL, updated_at = NOW()
          WHERE id = $1 RETURNING api_port`, [row.id, PORT_START]);
      const port = r.rows[0].api_port;
      const url = `http://${API_HOST}:${port}`;
      const u = await pool.query('UPDATE companies SET api_url = $2 WHERE id = $1 RETURNING *', [row.id, url]);
      return u.rows[0];
    } catch (err) {
      if (err.code !== '23505') throw err; // port taken by a concurrent registration: try the next one
    }
  }
  throw new Error('Could not allocate an API port');
}

async function ensureRoleAndDatabase(row, dbPassword) {
  const admin = superPool();
  try {
    const exists = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [row.db_user]);
    const roleSql = await admin.query(
      `SELECT format(${exists.rows[0] ? "'ALTER ROLE %I LOGIN PASSWORD %L'" : "'CREATE ROLE %I LOGIN PASSWORD %L'"}, $1::text, $2::text) AS sql`,
      [row.db_user, dbPassword]);
    await admin.query(roleSql.rows[0].sql);
    await setStep(row.id, 'db_role');

    const dbExists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [row.db_name]);
    if (!dbExists.rows[0]) {
      const createSql = await admin.query('SELECT format(\'CREATE DATABASE %I OWNER %I\', $1::text, $2::text) AS sql', [row.db_name, row.db_user]);
      await admin.query(createSql.rows[0].sql);
    }
    // Other company roles must not even be able to connect to this database.
    const revoke = await admin.query('SELECT format(\'REVOKE ALL ON DATABASE %I FROM PUBLIC\', $1::text) AS sql', [row.db_name]);
    await admin.query(revoke.rows[0].sql);
    await setStep(row.id, 'database');
  } finally {
    await admin.end();
  }
}

function companyClient(row, dbPassword) {
  const u = superuserUrl();
  return new Client({ host: u.hostname, port: u.port || 5432, user: row.db_user, password: dbPassword, database: row.db_name });
}

async function applySchema(row, client) {
  const hasUsers = (await client.query("SELECT to_regclass('public.users') AS t")).rows[0].t;
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);

  if (!hasUsers) {
    const manifest = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, 'baseline.json'), 'utf8'));
    const sql = fs.readFileSync(path.join(SCHEMA_DIR, manifest.file), 'utf8');
    try {
      await client.query('BEGIN');
      await client.query(sql);
      for (const m of manifest.includesMigrations) {
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING', [m]);
      }
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK'); throw err; }
  }

  const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    try {
      await client.query('BEGIN');
      await client.query(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK'); throw new Error(`migration ${file}: ${err.message}`); }
  }
  await setStep(row.id, 'schema');
}

// Creates the first Corporate HR account, or re-issues its temporary password if the earlier
// one was never delivered (admin_credentials_issued_at still null) or a reset was requested.
// Returns the plaintext temporary password only when one was (re)issued.
async function ensureAdmin(row, client, { forceReset = false } = {}) {
  const existing = await client.query(
    "SELECT id FROM users WHERE company_id = $1 AND email = $2 AND role = 'corporate_hr'", [row.company_key, row.admin_email.toLowerCase()]);
  if (existing.rows[0] && row.admin_credentials_issued_at && !forceReset) return null;

  const pw = temporaryPassword();
  const hash = await bcrypt.hash(pw, 12);
  if (existing.rows[0]) {
    await client.query(
      "UPDATE users SET password_hash = $1, must_change_password = true, status = 'active', updated_at = NOW() WHERE id = $2",
      [hash, existing.rows[0].id]);
  } else {
    await client.query(
      `INSERT INTO users (company_id, email, password_hash, full_name, role, must_change_password)
       VALUES ($1, $2, $3, $4, 'corporate_hr', true)`,
      [row.company_key, row.admin_email.toLowerCase(), hash, `${row.name} HR Admin`]);
  }
  return pw;
}

function writeEnvFile(row, dbPassword, jwtSecret) {
  if (!fs.existsSync(COMPANY_API_DIR)) throw new Error(`company-api folder not found at ${COMPANY_API_DIR}`);
  const db = superuserUrl();
  const lines = [
    '# Generated by control-api provisioning. Contains secrets - do not commit or share.',
    `PORT=${row.api_port}`,
    `COMPANY_ID=${row.company_key}`,
    `COMPANY_NAME=${envValue(row.name)}`,
    `COMPANY_DOMAIN=${envValue(row.domain)}`,
    `DATABASE_URL=postgres://${row.db_user}:${dbPassword}@${db.hostname}:${db.port || 5432}/${row.db_name}`,
    `JWT_SECRET=${jwtSecret}`,
    'JWT_EXPIRES_IN=8h',
    `UPLOAD_DIR=./uploads/${row.company_key}`,
    `ALLOWED_ORIGINS=${WEB_ORIGIN}`,
    `NODE_ENV=${process.env.COMPANY_API_NODE_ENV || process.env.NODE_ENV || 'development'}`,
    // Lets the control plane pull aggregate-only metrics (GET /internal/metrics). Omitted when not configured.
    ...(process.env.INTERNAL_METRICS_KEY ? [`INTERNAL_METRICS_KEY=${process.env.INTERNAL_METRICS_KEY}`] : []),
    ''
  ];
  const target = path.join(COMPANY_API_DIR, row.env_file);
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, lines.join('\n'), { mode: 0o600 });
  fs.renameSync(tmp, target);
}

// Probes the company's API. Returns { ok, detail }. Never throws.
async function probeHealth(row) {
  if (!row.api_url) return { ok: null, detail: 'No API registered for this company' };
  try {
    const res = await fetch(`${row.api_url}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (!res.ok) return { ok: false, detail: `API answered HTTP ${res.status}` };
    const body = await res.json();
    if (row.company_key && body.company_id !== row.company_key) {
      return { ok: false, detail: 'API at this address belongs to a different company' };
    }
    return { ok: true, detail: 'API healthy' };
  } catch (err) {
    return { ok: false, detail: err.name === 'TimeoutError' ? 'API did not respond in time' : 'API is not reachable' };
  }
}

async function recordHealth(id, h) {
  const r = await pool.query(
    'UPDATE companies SET last_health_at = NOW(), last_health_ok = $2, last_health_detail = $3 WHERE id = $1 RETURNING *',
    [id, h.ok, h.detail]);
  return r.rows[0];
}

// ---------- orchestration ----------
async function audit(actor, action, companyId, detail) {
  await pool.query(
    'INSERT INTO control_audit_log (admin_id, action, target_company_id, detail, ip_address) VALUES ($1, $2, $3, $4, $5)',
    [actor.id, action, companyId, detail ? JSON.stringify(detail) : null, actor.ip || null]);
}

async function verifyAndActivate(row, actor) {
  const h = await probeHealth(row);
  row = await recordHealth(row.id, h);
  if (h.ok) {
    const r = await pool.query(
      `UPDATE companies SET provisioning_status = 'complete', provisioning_error = NULL, provisioning_step = 'verify',
              status = CASE WHEN status = 'provisioning' THEN 'active' ELSE status END,
              provisioned_at = COALESCE(provisioned_at, NOW()), updated_at = NOW()
        WHERE id = $1 RETURNING *`, [row.id]);
    if (row.status === 'provisioning') await audit(actor, 'COMPANY_ACTIVATED', row.id, { api_url: row.api_url });
    return r.rows[0];
  }
  // A company that was already fully provisioned keeps its state if the API is merely down now.
  if (row.provisioning_status === 'complete') return row;
  const r = await pool.query(
    `UPDATE companies SET provisioning_status = 'awaiting_api', provisioning_step = 'config',
            provisioning_error = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [row.id, `${h.detail} at ${row.api_url}`]);
  return r.rows[0];
}

// Runs (or resumes) provisioning for a company. actor = { id, ip } of the Super Admin.
async function provision(companyId, actor) {
  const current = (await pool.query('SELECT * FROM companies WHERE id = $1', [companyId])).rows[0];
  if (!current) throw new ProvisioningError(404, 'NOT_FOUND', 'Company not found');
  if (current.provisioning_status === 'legacy') {
    throw new ProvisioningError(409, 'LEGACY_COMPANY', 'This is a legacy record that was not created by the provisioning system');
  }
  if (current.provisioning_status === 'complete') {
    const row = await verifyAndActivate(current, actor); // just a fresh health check
    return { company: row, initial_admin: null };
  }
  if (current.provisioning_status === 'awaiting_api') {
    return { company: await verifyAndActivate(current, actor), initial_admin: null };
  }

  // Claim the run atomically so two concurrent requests cannot provision the same company.
  const claimed = await pool.query(
    `UPDATE companies SET provisioning_status = 'running', provisioning_attempts = provisioning_attempts + 1,
            provisioning_error = NULL, updated_at = NOW()
      WHERE id = $1 AND (provisioning_status IN ('pending', 'failed')
             OR (provisioning_status = 'running' AND updated_at < NOW() - INTERVAL '5 minutes'))
      RETURNING *`, [companyId]);
  if (!claimed.rows[0]) throw new ProvisioningError(409, 'ALREADY_RUNNING', 'Provisioning is already in progress');
  let row = claimed.rows[0];

  let client;
  try {
    row = await allocatePort(row);
    await setStep(row.id, 'allocate');

    // Reuse secrets from an existing env file so a retry never breaks a half-configured API.
    const existingEnv = readEnvFile(path.join(COMPANY_API_DIR, row.env_file));
    const dbPassword = existingEnv?.DATABASE_URL
      ? decodeURIComponent(new URL(existingEnv.DATABASE_URL).password)
      : crypto.randomBytes(24).toString('hex');
    const jwtSecret = existingEnv?.JWT_SECRET || crypto.randomBytes(48).toString('hex');

    await ensureRoleAndDatabase(row, dbPassword);

    client = companyClient(row, dbPassword);
    await client.connect();
    await applySchema(row, client);

    const tempPassword = await ensureAdmin(row, client);
    await setStep(row.id, 'admin');
    await client.end(); client = null;

    writeEnvFile(row, dbPassword, jwtSecret);
    await setStep(row.id, 'config');

    if (tempPassword) {
      await pool.query('UPDATE companies SET admin_credentials_issued_at = NOW() WHERE id = $1', [row.id]);
      await audit(actor, 'COMPANY_ADMIN_CREDENTIALS_ISSUED', row.id, { admin_email: row.admin_email });
    }
    const fresh = (await pool.query('SELECT * FROM companies WHERE id = $1', [row.id])).rows[0];
    const final = await verifyAndActivate(fresh, actor);
    return {
      company: final,
      initial_admin: tempPassword ? { email: row.admin_email, temporary_password: tempPassword, must_change_password: true } : null
    };
  } catch (err) {
    if (client) await client.end().catch(() => {});
    const message = sanitize(err);
    const failed = await pool.query(
      `UPDATE companies SET provisioning_status = 'failed', provisioning_error = $2, updated_at = NOW()
        WHERE id = $1 RETURNING *`, [companyId, message]);
    await audit(actor, 'COMPANY_PROVISIONING_FAILED', companyId, { step: failed.rows[0]?.provisioning_step, error: message }).catch(() => {});
    return { company: failed.rows[0], initial_admin: null };
  }
}

// Issues a new temporary password for the company's initial HR admin (e.g. the first one was lost).
async function resetAdminPassword(companyId, actor) {
  const row = (await pool.query('SELECT * FROM companies WHERE id = $1', [companyId])).rows[0];
  if (!row) throw new ProvisioningError(404, 'NOT_FOUND', 'Company not found');
  if (!['awaiting_api', 'complete'].includes(row.provisioning_status)) {
    throw new ProvisioningError(409, 'NOT_PROVISIONED', 'Company has not been provisioned yet');
  }
  const env = readEnvFile(path.join(COMPANY_API_DIR, row.env_file));
  if (!env?.DATABASE_URL) throw new ProvisioningError(409, 'NO_CONFIG', 'Company API configuration file is missing');
  const u = new URL(env.DATABASE_URL);
  const client = new Client({ host: u.hostname, port: u.port || 5432, user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password), database: u.pathname.slice(1) });
  await client.connect();
  try {
    const pw = await ensureAdmin(row, client, { forceReset: true });
    await pool.query('UPDATE companies SET admin_credentials_issued_at = NOW() WHERE id = $1', [row.id]);
    await audit(actor, 'COMPANY_ADMIN_PASSWORD_RESET', row.id, { admin_email: row.admin_email });
    return { email: row.admin_email, temporary_password: pw, must_change_password: true };
  } finally {
    await client.end();
  }
}

// Flips the suspension flag inside the company's own database (read by the company API).
// Returns true when enforced, false for legacy records that have no managed database.
async function setTenantSuspended(row, suspended) {
  if (!['awaiting_api', 'complete'].includes(row.provisioning_status)) return false;
  const admin = new Pool({ connectionString: superuserUrl(row.db_name).href, max: 1 });
  try {
    await admin.query(
      `UPDATE tenant_state SET suspended = $1, suspended_at = CASE WHEN $1 THEN NOW() ELSE NULL END, updated_at = NOW() WHERE id = true`,
      [suspended]);
    return true;
  } finally {
    await admin.end();
  }
}

module.exports = {
  provision, resetAdminPassword, setTenantSuspended, probeHealth, recordHealth,
  publicCompany, nextAction, ProvisioningError, sanitize
};
