const crypto = require('crypto');
const express = require('express');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');
const metrics = require('../services/metrics');

const router = express.Router();

const ok = (res, data, extra = {}) => res.json({ status: 'success', ...extra, data, timestamp: new Date().toISOString() });
const reply = (res, status, code, message) => res.status(status).json({ status: 'error', message, code, timestamp: new Date().toISOString() });
const serverError = (res, err, context) => { console.error(`${context}:`, err); return reply(res, 500, 'SERVER_ERROR', 'Internal server error'); };

// Latest snapshot per company. Every figure is an aggregate pulled from that company's own API.
const LATEST = `
  LEFT JOIN LATERAL (
    SELECT * FROM metrics_snapshots WHERE company_id = c.id ORDER BY collected_at DESC LIMIT 1
  ) ms ON true`;

const SUMS = ['total_applications', 'pending_applications', 'approved_applications', 'rejected_applications', 'total_customers',
  'applications_last_30_days', 'active_loans', 'completed_loans', 'overdue_installments', 'disbursed_amount', 'outstanding_principal'];

// GET /api/dashboard/global — platform totals: the sum of each CONNECTED company's latest snapshot.
// Companies without a registered API (old test rows) are counted but never contribute figures.
router.get('/global', requireSuperAdmin, async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT COUNT(*) AS total_companies,
             COUNT(*) FILTER (WHERE c.status = 'active') AS active_companies,
             COUNT(*) FILTER (WHERE c.status = 'suspended') AS suspended_companies,
             COUNT(*) FILTER (WHERE c.status = 'provisioning') AS provisioning_companies,
             COUNT(*) FILTER (WHERE c.api_url IS NOT NULL) AS connected_companies,
             COUNT(*) FILTER (WHERE c.api_url IS NOT NULL AND c.last_health_ok IS TRUE) AS healthy_companies,
             COUNT(*) FILTER (WHERE c.api_url IS NOT NULL AND c.last_health_ok IS FALSE) AS unhealthy_companies,
             COUNT(ms.id) FILTER (WHERE c.api_url IS NOT NULL) AS companies_reporting,
             MIN(ms.collected_at) FILTER (WHERE c.api_url IS NOT NULL) AS oldest_metrics_at,
             MAX(ms.collected_at) FILTER (WHERE c.api_url IS NOT NULL) AS newest_metrics_at,
             ${SUMS.map((f) => `COALESCE(SUM(ms.${f}) FILTER (WHERE c.api_url IS NOT NULL), 0) AS ${f}`).join(',\n             ')}
        FROM companies c ${LATEST}`);
    const row = r.rows[0];
    const out = { ...row };
    for (const f of [...SUMS, 'total_companies', 'active_companies', 'suspended_companies', 'provisioning_companies',
      'connected_companies', 'healthy_companies', 'unhealthy_companies', 'companies_reporting']) out[f] = Number(row[f]);
    ok(res, out);
  } catch (err) {
    serverError(res, err, 'Global dashboard error');
  }
});

// GET /api/dashboard/companies — per-company figures, health and how fresh the figures are
router.get('/companies', requireSuperAdmin, async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT c.id, c.name, c.domain, c.status, c.admin_email, c.company_key, c.api_url, c.provisioning_status,
             c.last_health_at, c.last_health_ok, c.last_health_detail, c.last_metrics_at, c.last_metrics_error, c.created_at,
             ms.collected_at AS metrics_collected_at,
             ${SUMS.map((f) => `COALESCE(ms.${f}, 0) AS ${f}`).join(', ')}
        FROM companies c ${LATEST}
       ORDER BY c.created_at ASC`);
    ok(res, r.rows.map((row) => {
      const out = { ...row };
      for (const f of SUMS) out[f] = Number(row[f]);
      return out;
    }));
  } catch (err) {
    serverError(res, err, 'Companies dashboard error');
  }
});

// GET /api/dashboard/trend?company=<id> — total applications over time from recorded snapshots (one point per day)
router.get('/trend', requireSuperAdmin, async (req, res) => {
  const companyId = typeof req.query.company === 'string' && /^[0-9a-f-]{36}$/i.test(req.query.company) ? req.query.company : null;
  try {
    const r = await pool.query(`
      WITH daily AS (
        SELECT DISTINCT ON (company_id, date_trunc('day', collected_at))
               company_id, date_trunc('day', collected_at) AS day, total_applications, active_loans, outstanding_principal
          FROM metrics_snapshots
         WHERE collected_at >= NOW() - INTERVAL '90 days' ${companyId ? 'AND company_id = $1' : ''}
         ORDER BY company_id, date_trunc('day', collected_at), collected_at DESC)
      SELECT to_char(day, 'YYYY-MM-DD') AS day, SUM(total_applications)::int AS total_applications,
             SUM(active_loans)::int AS active_loans, SUM(outstanding_principal)::float AS outstanding_principal
        FROM daily GROUP BY day ORDER BY day`, companyId ? [companyId] : []);
    ok(res, r.rows);
  } catch (err) {
    serverError(res, err, 'Trend error');
  }
});

// POST /api/dashboard/refresh — probe every registered company API and pull fresh aggregate figures
router.post('/refresh', requireSuperAdmin, async (req, res) => {
  try {
    const results = await metrics.refreshAll();
    await pool.query(
      'INSERT INTO control_audit_log (admin_id, action, detail, ip_address) VALUES ($1, $2, $3, $4)',
      [req.admin.id, 'METRICS_REFRESHED', JSON.stringify({
        companies: results.length, updated: results.filter((r) => r.metrics_ok).length,
      }), req.ip]);
    ok(res, results, { message: `${results.filter((r) => r.metrics_ok).length} of ${results.length} companies updated` });
  } catch (err) {
    serverError(res, err, 'Metrics refresh error');
  }
});

// POST /api/dashboard/metrics/:companyId — legacy push from a company API (kept for compatibility).
// Service-to-service, authenticated with INTERNAL_METRICS_KEY in the x-internal-key header;
// disabled rather than open when the key is not configured.
function internalKeyValid(req) {
  const expected = process.env.INTERNAL_METRICS_KEY;
  const provided = req.headers['x-internal-key'];
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUSH_FIELDS = ['total_applications', 'pending_applications', 'approved_applications', 'rejected_applications', 'total_customers'];

router.post('/metrics/:companyId', async (req, res) => {
  if (!process.env.INTERNAL_METRICS_KEY) return reply(res, 503, 'NOT_CONFIGURED', 'Metrics ingestion is not configured');
  if (!internalKeyValid(req)) return reply(res, 401, 'UNAUTHORIZED', 'Unauthorized');

  const { companyId } = req.params;
  if (!UUID_RE.test(companyId)) return reply(res, 400, 'VALIDATION_ERROR', 'Invalid company id');

  const values = [];
  for (const f of PUSH_FIELDS) {
    const n = req.body?.[f] ?? 0;
    if (!Number.isInteger(n) || n < 0) return reply(res, 400, 'VALIDATION_ERROR', `${f} must be a non-negative integer`);
    values.push(n);
  }

  try {
    const exists = await pool.query('SELECT 1 FROM companies WHERE id = $1', [companyId]);
    if (!exists.rows[0]) return reply(res, 404, 'NOT_FOUND', 'Company not found');
    await pool.query(
      `INSERT INTO metrics_snapshots (company_id, ${PUSH_FIELDS.join(', ')}) VALUES ($1, $2, $3, $4, $5, $6)`,
      [companyId, ...values]);
    await pool.query('UPDATE companies SET last_metrics_at = NOW(), last_metrics_error = NULL WHERE id = $1', [companyId]);
    res.json({ status: 'success', message: 'Metrics updated', timestamp: new Date().toISOString() });
  } catch (err) {
    serverError(res, err, 'Metrics update error');
  }
});

module.exports = router;
