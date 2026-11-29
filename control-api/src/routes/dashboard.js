const crypto = require('crypto');
const express = require('express');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/dashboard/global — totals across all companies
router.get('/global', requireSuperAdmin, async (req, res) => {
  try {
    // Get latest snapshot per company and sum them
    const result = await pool.query(`
      SELECT
        COUNT(DISTINCT c.id) AS total_companies,
        COUNT(DISTINCT CASE WHEN c.status = 'active' THEN c.id END) AS active_companies,
        COUNT(DISTINCT CASE WHEN c.status = 'suspended' THEN c.id END) AS suspended_companies,
        COALESCE(SUM(ms.total_applications), 0) AS total_applications,
        COALESCE(SUM(ms.pending_applications), 0) AS pending_applications,
        COALESCE(SUM(ms.approved_applications), 0) AS approved_applications,
        COALESCE(SUM(ms.rejected_applications), 0) AS rejected_applications,
        COALESCE(SUM(ms.total_customers), 0) AS total_customers
      FROM companies c
      LEFT JOIN LATERAL (
        SELECT * FROM metrics_snapshots
        WHERE company_id = c.id
        ORDER BY collected_at DESC
        LIMIT 1
      ) ms ON true
    `);

    res.json({
      status: 'success',
      data: result.rows[0],
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Global dashboard error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/dashboard/companies — per-company breakdown
router.get('/companies', requireSuperAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        c.id, c.name, c.domain, c.status, c.admin_email,
        COALESCE(ms.total_applications, 0) AS total_applications,
        COALESCE(ms.pending_applications, 0) AS pending_applications,
        COALESCE(ms.approved_applications, 0) AS approved_applications,
        COALESCE(ms.rejected_applications, 0) AS rejected_applications,
        COALESCE(ms.total_customers, 0) AS total_customers,
        ms.collected_at AS metrics_collected_at
      FROM companies c
      LEFT JOIN LATERAL (
        SELECT * FROM metrics_snapshots
        WHERE company_id = c.id
        ORDER BY collected_at DESC
        LIMIT 1
      ) ms ON true
      ORDER BY c.created_at ASC
    `);

    res.json({
      status: 'success',
      data: result.rows,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Companies dashboard error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// POST /api/dashboard/metrics/:companyId — a company API pushes aggregate counts.
// This is a service-to-service call, not a Super Admin call: it is authenticated with a
// shared secret (INTERNAL_METRICS_KEY, sent as the x-internal-key header). If the key is not
// configured the endpoint is disabled rather than open.
function internalKeyValid(req) {
  const expected = process.env.INTERNAL_METRICS_KEY;
  const provided = req.headers['x-internal-key'];
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const METRIC_FIELDS = ['total_applications', 'pending_applications', 'approved_applications',
  'rejected_applications', 'total_customers'];

router.post('/metrics/:companyId', async (req, res) => {
  const reply = (status, code, message) => res.status(status).json({
    status: 'error', message, code, timestamp: new Date().toISOString()
  });

  if (!process.env.INTERNAL_METRICS_KEY) return reply(503, 'NOT_CONFIGURED', 'Metrics ingestion is not configured');
  if (!internalKeyValid(req)) return reply(401, 'UNAUTHORIZED', 'Unauthorized');

  const { companyId } = req.params;
  if (!UUID_RE.test(companyId)) return reply(400, 'VALIDATION_ERROR', 'Invalid company id');

  const values = [];
  for (const f of METRIC_FIELDS) {
    const n = req.body?.[f] ?? 0;
    if (!Number.isInteger(n) || n < 0) return reply(400, 'VALIDATION_ERROR', `${f} must be a non-negative integer`);
    values.push(n);
  }

  try {
    const exists = await pool.query('SELECT 1 FROM companies WHERE id = $1', [companyId]);
    if (!exists.rows[0]) return reply(404, 'NOT_FOUND', 'Company not found');

    await pool.query(
      `INSERT INTO metrics_snapshots
         (company_id, total_applications, pending_applications,
          approved_applications, rejected_applications, total_customers)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [companyId, ...values]
    );
    res.json({ status: 'success', message: 'Metrics updated', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Metrics update error:', err);
    reply(500, 'SERVER_ERROR', 'Internal server error');
  }
});

module.exports = router;
