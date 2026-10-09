const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, COMPANY_ID } = require('../middleware/tenant');

const router = express.Router();
router.use(requireAuth, requireRole('company_admin', 'manager', 'officer', 'viewer'));

// GET /api/reports/summary — application counts for this company
router.get('/summary', async (req, res) => {
  const { from, to } = req.query;
  try {
    let dateFilter = '';
    const params = [COMPANY_ID];
    if (from) { params.push(from); dateFilter += ` AND created_at >= $${params.length}`; }
    if (to)   { params.push(to);   dateFilter += ` AND created_at <= $${params.length}`; }

    const result = await pool.query(
      `SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'submitted') AS submitted,
        COUNT(*) FILTER (WHERE status = 'under_review') AS under_review,
        COUNT(*) FILTER (WHERE status = 'approved') AS approved,
        COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
        COUNT(*) FILTER (WHERE status = 'more_information_required') AS more_info_required,
        COUNT(*) FILTER (WHERE status = 'draft') AS draft
       FROM applications WHERE company_id = $1 ${dateFilter}`,
      params
    );

    const customerCount = await pool.query(
      `SELECT COUNT(*) AS total FROM customers WHERE company_id = $1`, [COMPANY_ID]
    );

    res.json({
      applications: result.rows[0],
      total_customers: parseInt(customerCount.rows[0].total)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/reports/applications — paginated list with filters
router.get('/applications', async (req, res) => {
  const { status, from, to, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  try {
    let conditions = [`a.company_id = $1`];
    let params = [COMPANY_ID];
    let i = 2;
    if (status) { conditions.push(`a.status = $${i++}`); params.push(status); }
    if (from)   { conditions.push(`a.created_at >= $${i++}`); params.push(from); }
    if (to)     { conditions.push(`a.created_at <= $${i++}`); params.push(to); }
    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(
      `SELECT a.id, a.status, a.loan_amount, a.loan_purpose, a.created_at, a.decided_at,
              c.full_name AS customer_name, c.email AS customer_email
       FROM applications a JOIN customers c ON a.customer_id = c.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.created_at DESC
       LIMIT $${i++} OFFSET $${i++}`,
      params
    );

    res.json({ data: result.rows, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
