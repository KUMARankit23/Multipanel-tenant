const express = require('express');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireSuperAdmin);

// GET /api/audit — view control audit log
router.get('/', async (req, res) => {
  const { company_id, action, from, to, page = 1, limit = 50 } = req.query;
  const offset = (page - 1) * limit;

  try {
    let conditions = [];
    let params = [];
    let i = 1;

    if (company_id) {
      conditions.push(`cal.target_company_id = $${i++}`);
      params.push(company_id);
    }
    if (action) {
      conditions.push(`cal.action = $${i++}`);
      params.push(action);
    }
    if (from) {
      conditions.push(`cal.created_at >= $${i++}`);
      params.push(from);
    }
    if (to) {
      conditions.push(`cal.created_at <= $${i++}`);
      params.push(to);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(
      `SELECT
         cal.id, cal.action, cal.detail, cal.ip_address, cal.created_at,
         sa.email AS admin_email, sa.full_name AS admin_name,
         c.name AS company_name, c.domain AS company_domain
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
        total: result.rows.length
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
