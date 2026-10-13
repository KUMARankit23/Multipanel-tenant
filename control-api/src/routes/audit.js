const express = require('express');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireSuperAdmin);

// GET /api/audit — view control audit log
router.get('/', async (req, res) => {
  const { company, action, from, to, page = 1, limit = 50 } = req.query;
  const offset = (page - 1) * limit;

  try {
    let conditions = [];
    let params = [];
    let i = 1;

    if (company && company !== 'all') {
      conditions.push(`c.id::text = $${i++}`);
      params.push(company);
    }
    if (action) {
      conditions.push(`cal.action ILIKE $${i++}`);
      params.push(`%${action}%`);
    }
    if (from) {
      conditions.push(`cal.created_at >= $${i++}`);
      params.push(new Date(from));
    }
    if (to) {
      conditions.push(`cal.created_at <= $${i++}`);
      params.push(new Date(to));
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
      error: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
