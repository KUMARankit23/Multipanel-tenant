const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/tenant');
const pool = require('../db/pool');

// EMPLOYEE: Apply for Loan
router.post('/apply', requireAuth, async (req, res) => {
  try {
    const { loan_amount, loan_purpose, loan_tenure_months } = req.body;
    const customer_id = req.user.id;
    const company_id = process.env.COMPANY_ID;

    if (!loan_amount || !loan_purpose || !loan_tenure_months) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const emi_amount = (loan_amount / loan_tenure_months).toFixed(2);

    const result = await pool.query(
      `INSERT INTO applications 
       (customer_id, status, loan_amount, loan_purpose, loan_tenure_months, emi_amount, company_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [customer_id, 'DRAFT', loan_amount, loan_purpose, loan_tenure_months, emi_amount, company_id]
    );

    res.json({
      status: 'success',
      message: 'Application created',
      application_id: result.rows[0].id,
      data: result.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create application' });
  }
});

// EMPLOYEE: Submit Application
router.post('/:id/submit', requireAuth, async (req, res) => {
  try {
    const app_id = req.params.id;
    const customer_id = req.user.id;

    const result = await pool.query(
      `UPDATE applications 
       SET status = $1, submitted_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND customer_id = $3
       RETURNING *`,
      ['SUBMITTED', app_id, customer_id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Application not found' });
    }

    res.json({ status: 'success', message: 'Application submitted', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit application' });
  }
});

// STAFF: Get All Applications
router.get('/staff/queue', requireAuth, requireRole(['officer', 'manager', 'company_admin']), async (req, res) => {
  try {
    const { status = 'SUBMITTED', page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT a.*, c.full_name, c.email, c.monthly_salary
       FROM applications a
       LEFT JOIN users c ON a.customer_id = c.id
       WHERE a.status = $1
       ORDER BY a.submitted_at ASC
       LIMIT $2 OFFSET $3`,
      [status, limit, offset]
    );

    res.json({
      status: 'success',
      data: result.rows,
      total: result.rows.length,
      page: parseInt(page),
      pages: 1
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch applications' });
  }
});

// STAFF: Review Application
router.post('/:id/review', requireAuth, requireRole(['officer', 'manager', 'company_admin']), async (req, res) => {
  try {
    const app_id = req.params.id;
    const staff_id = req.user.id;

    const result = await pool.query(
      `UPDATE applications 
       SET status = $1, verified_by = $2, verified_at = NOW(), updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      ['UNDER_REVIEW', staff_id, app_id]
    );

    res.json({ status: 'success', message: 'Application marked for review', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to review application' });
  }
});

// STAFF: Approve Application
router.post('/:id/approve', requireAuth, requireRole(['manager', 'company_admin']), async (req, res) => {
  try {
    const app_id = req.params.id;
    const staff_id = req.user.id;

    const result = await pool.query(
      `UPDATE applications 
       SET status = $1, final_status = $2, approved_by = $3, approved_at = NOW(), updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      ['APPROVED', 'APPROVED', staff_id, app_id]
    );

    res.json({ status: 'success', message: 'Application approved', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to approve application' });
  }
});

// STAFF: Reject Application
router.post('/:id/reject', requireAuth, requireRole(['manager', 'company_admin']), async (req, res) => {
  try {
    const app_id = req.params.id;
    const staff_id = req.user.id;
    const { rejection_reason = '' } = req.body;

    const result = await pool.query(
      `UPDATE applications 
       SET status = $1, final_status = $2, rejected_by = $3, rejected_at = NOW(), rejection_reason = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      ['REJECTED', 'REJECTED', staff_id, rejection_reason, app_id]
    );

    res.json({ status: 'success', message: 'Application rejected', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reject application' });
  }
});

// EMPLOYEE: Get Application Status
router.get('/:id/status', requireAuth, async (req, res) => {
  try {
    const app_id = req.params.id;
    const customer_id = req.user.id;

    const result = await pool.query(
      `SELECT * FROM applications 
       WHERE id = $1 AND customer_id = $2`,
      [app_id, customer_id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Application not found' });
    }

    res.json({
      status: 'success',
      application: result.rows[0],
      history: []
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch status' });
  }
});

module.exports = router;
