const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, COMPANY_ID } = require('../middleware/tenant');

const router = express.Router();
router.use(requireAuth, requireRole('company_admin', 'manager', 'officer', 'viewer'));

// GET /api/employees — list all employees with their loan summary
router.get('/', async (req, res) => {
  const { search, dept, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  try {
    let conditions = [`c.company_id = $1`];
    let params = [COMPANY_ID];
    let i = 2;
    if (search) { conditions.push(`(c.full_name ILIKE $${i} OR c.employee_id ILIKE $${i} OR c.email ILIKE $${i})`); params.push(`%${search}%`); i++; }
    if (dept)   { conditions.push(`c.department = $${i++}`); params.push(dept); }

    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(
      `SELECT
         c.id, c.email, c.full_name, c.phone, c.employee_id, c.department,
         c.designation, c.monthly_salary, c.status, c.created_at,
         COUNT(a.id) AS total_applications,
         COUNT(a.id) FILTER (WHERE a.status = 'approved') AS approved_loans,
         COUNT(a.id) FILTER (WHERE a.status IN ('submitted','under_review','more_information_required')) AS pending_loans,
         COALESCE(SUM(a.loan_amount) FILTER (WHERE a.status = 'approved'), 0) AS total_approved_amount
       FROM customers c
       LEFT JOIN applications a ON a.customer_id = c.id AND a.company_id = c.company_id
       WHERE ${conditions.join(' AND ')}
       GROUP BY c.id
       ORDER BY c.full_name
       LIMIT $${i++} OFFSET $${i++}`,
      params
    );

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM customers c WHERE ${conditions.slice(0, params.length - 2).join(' AND ')}`,
      params.slice(0, -2)
    );

    // Get departments for filter
    const depts = await pool.query(
      `SELECT DISTINCT department FROM customers WHERE company_id=$1 AND department IS NOT NULL ORDER BY department`,
      [COMPANY_ID]
    );

    res.json({
      data: result.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      limit: parseInt(limit),
      departments: depts.rows.map(d => d.department)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/employees/:id — single employee detail with all their applications
router.get('/:id', async (req, res) => {
  try {
    const emp = await pool.query(
      `SELECT id, email, full_name, phone, address, employee_id, department, designation,
              monthly_salary, date_of_birth, pan_number, status, created_at
       FROM customers WHERE id=$1 AND company_id=$2`,
      [req.params.id, COMPANY_ID]
    );
    if (!emp.rows[0]) return res.status(404).json({ error: 'Employee not found' });

    const apps = await pool.query(
      `SELECT id, status, loan_amount, loan_purpose, loan_type, interest_rate,
              emi_amount, loan_tenure_months, created_at, decided_at
       FROM applications WHERE customer_id=$1 AND company_id=$2 ORDER BY created_at DESC`,
      [req.params.id, COMPANY_ID]
    );

    res.json({ ...emp.rows[0], applications: apps.rows });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
