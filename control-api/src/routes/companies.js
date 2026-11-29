const crypto = require('crypto');
const express = require('express');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');
const provisioning = require('../services/provisioning');

const router = express.Router();

// All company routes require Super Admin auth
router.use(requireSuperAdmin);

// ---------- response helpers ----------
const ok = (res, data, extra = {}, status = 200) =>
  res.status(status).json({ status: 'success', ...extra, data, timestamp: new Date().toISOString() });
const fail = (res, status, code, message) =>
  res.status(status).json({ status: 'error', message, code, timestamp: new Date().toISOString() });
const serverError = (res, err, context) => {
  console.error(`${context}:`, err);
  return fail(res, 500, 'SERVER_ERROR', 'Internal server error');
};
const handle = (res, err, context) =>
  err instanceof provisioning.ProvisioningError ? fail(res, err.status, err.code, err.message) : serverError(res, err, context);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// A host name: one or more dot-separated labels of letters, numbers and hyphens (e.g. acme.example.com, or just acme).
const DOMAIN_RE = /^(?=.{3,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const DOMAIN_HELP = 'domain may contain only letters, numbers, hyphens and dots, with no spaces (for example acme.example.com or acme)';

router.param('id', (req, res, next, id) => (UUID_RE.test(id) ? next() : fail(res, 404, 'NOT_FOUND', 'Company not found')));

const actorOf = (req) => ({ id: req.admin.id, ip: req.ip });
const audit = (req, action, companyId, detail) => pool.query(
  'INSERT INTO control_audit_log (admin_id, action, target_company_id, detail, ip_address) VALUES ($1, $2, $3, $4, $5)',
  [req.admin.id, action, companyId, detail ? JSON.stringify(detail) : null, req.ip]);

function provisioningView(row) {
  return {
    status: row.provisioning_status, step: row.provisioning_step, error: row.provisioning_error,
    attempts: row.provisioning_attempts, api_url: row.api_url, next_action: provisioning.nextAction(row)
  };
}

// Adds the operator hint and drops the env file name before a row leaves the API.
function withNextAction({ env_file, ...row }) {
  return { ...row, next_action: provisioning.nextAction({ ...row, env_file }) };
}

// Never selects db_password / jwt_secret / db_user / env_file.
const COMPANY_COLUMNS = `c.id, c.name, c.domain, c.db_name, c.status, c.admin_email, c.created_at, c.updated_at,
  c.company_key, c.api_url, c.api_port, c.provisioning_status, c.provisioning_step, c.provisioning_error,
  c.provisioning_attempts, c.provisioned_at, c.last_health_at, c.last_health_ok, c.last_health_detail,
  c.suspension_enforced, c.env_file`;

// GET /api/companies — list all companies
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT ${COMPANY_COLUMNS},
        ms.total_applications, ms.pending_applications,
        ms.approved_applications, ms.rejected_applications,
        ms.total_customers, ms.collected_at as metrics_at
      FROM companies c
      LEFT JOIN LATERAL (
        SELECT * FROM metrics_snapshots
        WHERE company_id = c.id
        ORDER BY collected_at DESC
        LIMIT 1
      ) ms ON true
      ORDER BY c.created_at ASC
    `);
    ok(res, result.rows.map(withNextAction));
  } catch (err) {
    serverError(res, err, 'List companies error');
  }
});

// GET /api/companies/:id — single company detail
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(`SELECT ${COMPANY_COLUMNS} FROM companies c WHERE c.id = $1`, [req.params.id]);
    if (!result.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Company not found');
    ok(res, { ...withNextAction(result.rows[0]), provisioning: provisioningView(result.rows[0]) });
  } catch (err) {
    serverError(res, err, 'Get company error');
  }
});

// POST /api/companies — register a company and provision it.
// The company is created with status 'provisioning' and only becomes 'active' after its own
// API answers a health check. A failed or half-finished run is recorded and can be retried
// with POST /:id/provision. No database or JWT secret is ever returned.
router.post('/', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const domain = typeof req.body?.domain === 'string' ? req.body.domain.toLowerCase().trim() : '';
  const adminEmail = typeof req.body?.admin_email === 'string' ? req.body.admin_email.toLowerCase().trim() : '';

  if (name.length < 2 || name.length > 120) return fail(res, 400, 'VALIDATION_ERROR', 'name must be 2-120 characters');
  if (!DOMAIN_RE.test(domain)) return fail(res, 400, 'VALIDATION_ERROR', DOMAIN_HELP);
  if (adminEmail.length > 255 || !EMAIL_RE.test(adminEmail)) return fail(res, 400, 'VALIDATION_ERROR', 'admin_email must be a valid email address');

  const companyKey = `company_${crypto.randomBytes(4).toString('hex')}`;
  let company;
  try {
    const inserted = await pool.query(
      `INSERT INTO companies (name, domain, db_name, db_user, admin_email, created_by, status,
                              company_key, env_file, provisioning_status)
       VALUES ($1, $2, $3, $4, $5, $6, 'provisioning', $7, $8, 'pending')
       RETURNING id`,
      [name, domain, `${companyKey}_db`, `${companyKey}_user`, adminEmail, req.admin.id, companyKey, `.env.${companyKey}`]);
    company = inserted.rows[0];
    await audit(req, 'COMPANY_REGISTERED', company.id, { name, domain });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'DUPLICATE_ENTRY', 'A company with this domain already exists');
    return serverError(res, err, 'Create company error');
  }

  try {
    const result = await provisioning.provision(company.id, actorOf(req));
    const row = result.company;
    const done = row.provisioning_status === 'complete';
    ok(res, { company: provisioning.publicCompany(row), provisioning: provisioningView(row), initial_admin: result.initial_admin },
      { message: done ? 'Company registered and active'
        : row.provisioning_status === 'awaiting_api' ? 'Company provisioned; waiting for its API to start'
        : 'Company registered, but provisioning did not complete' },
      201);
  } catch (err) {
    handle(res, err, 'Provision company error');
  }
});

// POST /api/companies/:id/provision — retry provisioning, or re-verify a company awaiting its API.
router.post('/:id/provision', async (req, res) => {
  try {
    const result = await provisioning.provision(req.params.id, actorOf(req));
    const row = result.company;
    ok(res, { company: provisioning.publicCompany(row), provisioning: provisioningView(row), initial_admin: result.initial_admin });
  } catch (err) {
    handle(res, err, 'Provision retry error');
  }
});

// GET /api/companies/:id/health — live probe of the company's API
router.get('/:id/health', async (req, res) => {
  try {
    const found = await pool.query('SELECT * FROM companies WHERE id = $1', [req.params.id]);
    if (!found.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Company not found');
    const health = await provisioning.probeHealth(found.rows[0]);
    if (health.ok === null) return ok(res, { ok: null, detail: health.detail });
    const row = await provisioning.recordHealth(req.params.id, health);
    ok(res, { ok: row.last_health_ok, detail: row.last_health_detail, checked_at: row.last_health_at });
  } catch (err) {
    serverError(res, err, 'Health check error');
  }
});

// POST /api/companies/:id/refresh — probe this company's API and pull fresh aggregate figures
router.post('/:id/refresh', async (req, res) => {
  try {
    const found = await pool.query('SELECT * FROM companies WHERE id = $1', [req.params.id]);
    if (!found.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Company not found');
    if (!found.rows[0].api_url) return fail(res, 409, 'NO_API', 'This company has no API registered');
    ok(res, await require('../services/metrics').refreshCompany(found.rows[0]));
  } catch (err) {
    serverError(res, err, 'Company refresh error');
  }
});

// POST /api/companies/:id/admin/reset — issue a new one-time temporary password for the initial HR admin
router.post('/:id/admin/reset', async (req, res) => {
  try {
    const initialAdmin = await provisioning.resetAdminPassword(req.params.id, actorOf(req));
    ok(res, { initial_admin: initialAdmin });
  } catch (err) {
    handle(res, err, 'Admin reset error');
  }
});

// PATCH /api/companies/:id — update company metadata
router.patch('/:id', async (req, res) => {
  const body = req.body || {};
  const name = body.name === undefined ? null : String(body.name).trim();
  const domain = body.domain === undefined ? null : String(body.domain).toLowerCase().trim();
  const adminEmail = body.admin_email === undefined ? null : String(body.admin_email).toLowerCase().trim();

  if (name !== null && (name.length < 2 || name.length > 120)) return fail(res, 400, 'VALIDATION_ERROR', 'name must be 2-120 characters');
  if (domain !== null && !DOMAIN_RE.test(domain)) return fail(res, 400, 'VALIDATION_ERROR', DOMAIN_HELP);
  if (adminEmail !== null && !EMAIL_RE.test(adminEmail)) return fail(res, 400, 'VALIDATION_ERROR', 'admin_email must be a valid email address');

  try {
    const result = await pool.query(
      `UPDATE companies SET
        name = COALESCE($1, name),
        domain = COALESCE($2, domain),
        admin_email = COALESCE($3, admin_email),
        updated_at = NOW()
       WHERE id = $4
       RETURNING id, name, domain, status, admin_email, updated_at`,
      [name, domain, adminEmail, req.params.id]);
    if (!result.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Company not found');
    await audit(req, 'COMPANY_UPDATED', req.params.id, { fields: Object.keys(body).filter(k => ['name', 'domain', 'admin_email'].includes(k)) });
    ok(res, result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'DUPLICATE_ENTRY', 'A company with this domain already exists');
    serverError(res, err, 'Update company error');
  }
});

// Suspend / resume flip the flag inside the company's own database first (so the company API
// really blocks activity) and only then change the status here. If enforcement fails the status is
// left unchanged. Legacy records have no managed database, so there the change is bookkeeping only.
async function changeSuspension(req, res, { from, to, suspend, action, verb }) {
  try {
    const found = await pool.query('SELECT * FROM companies WHERE id = $1', [req.params.id]);
    const row = found.rows[0];
    if (!row) return fail(res, 404, 'NOT_FOUND', 'Company not found');
    if (row.status !== from) return fail(res, 409, 'INVALID_STATE', `Company is ${row.status}; only ${from} companies can be ${verb}`);

    let enforced;
    try {
      enforced = await provisioning.setTenantSuspended(row, suspend);
    } catch (err) {
      console.error(`${action} enforcement failed:`, provisioning.sanitize(err));
      await audit(req, `${action}_FAILED`, row.id, { reason: 'enforcement_failed' }).catch(() => {});
      return fail(res, 502, 'ENFORCEMENT_FAILED', 'Could not update the company database; the status was not changed');
    }

    const result = await pool.query(
      `UPDATE companies SET status = $2, suspension_enforced = $3, updated_at = NOW()
        WHERE id = $1 AND status = $4 RETURNING id, name, status, suspension_enforced`,
      [row.id, to, enforced, from]);
    if (!result.rows[0]) return fail(res, 409, 'INVALID_STATE', 'Company status changed concurrently');
    await audit(req, action, row.id, { enforced });
    ok(res, { company: result.rows[0], enforced },
      { message: `Company ${verb}${enforced ? '' : ' (record only: legacy company with no managed database)'}` });
  } catch (err) {
    serverError(res, err, `${action} error`);
  }
}

router.post('/:id/suspend', (req, res) =>
  changeSuspension(req, res, { from: 'active', to: 'suspended', suspend: true, action: 'COMPANY_SUSPENDED', verb: 'suspended' }));
router.post('/:id/resume', (req, res) =>
  changeSuspension(req, res, { from: 'suspended', to: 'active', suspend: false, action: 'COMPANY_RESUMED', verb: 'resumed' }));

module.exports = router;
