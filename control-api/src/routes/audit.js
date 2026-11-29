const express = require('express');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireSuperAdmin);

// GET /api/audit — view control audit log
router.get('/', async (req, res) => {
  const { company, action, from, to } = req.query;
  // Clamp paging so a client cannot pull the whole log in one request.
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const offset = (page - 1) * limit;

  for (const [name, value] of [['from', from], ['to', to]]) {
    if (value && Number.isNaN(Date.parse(value))) {
      return res.status(400).json({ status: 'error', message: `Invalid ${name} date`, code: 'VALIDATION_ERROR', timestamp: new Date().toISOString() });
    }
  }

  try {
    let conditions = [];
    let params = [];
    let i = 1;

    if (typeof company === 'string' && company && company !== 'all') {
      conditions.push(`c.id::text = $${i++}`);
      params.push(company);
    }
    if (typeof action === 'string' && action) {
      conditions.push(`cal.action ILIKE $${i++}`);
      params.push(`%${action.replace(/[\\%_]/g, '\\$&')}%`);
    }
    if (from) {
      conditions.push(`cal.created_at >= $${i++}::date`);
      params.push(from);
    }
    if (to) {
      // inclusive: everything up to the end of the "to" day
      conditions.push(`cal.created_at < ($${i++}::date + 1)`);
      params.push(to);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    params.push(parseInt(limit), parseInt(offset));

    // Get total count
    const countSQL = `SELECT COUNT(*) as total FROM control_audit_log cal
      LEFT JOIN super_admins sa ON cal.admin_id = sa.id
      LEFT JOIN companies c ON cal.target_company_id = c.id
      ${where}`;
    const countResult = await pool.query(countSQL, params.slice(0, -2));
    const total = parseInt(countResult.rows[0]?.total || 0);

    const result = await pool.query(
      `SELECT
         cal.id, cal.action, cal.detail, cal.ip_address, cal.created_at,
         sa.email AS admin_email, sa.full_name AS admin_name,
         c.name AS company_name, c.domain AS company_domain, c.id as company_id
       FROM control_audit_log cal
       LEFT JOIN super_admins sa ON cal.admin_id = sa.id
       LEFT JOIN companies c ON cal.target_company_id = c.id
       ${where}
       ORDER BY cal.created_at DESC
       LIMIT $${i++} OFFSET $${i++}`,
      params
    );

    res.json({
      status: 'success',
      data: result.rows,
      metadata: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: total
      },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Audit log error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
