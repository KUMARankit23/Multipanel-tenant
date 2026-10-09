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

// POST /api/dashboard/metrics/:companyId — push updated metrics from a company
// Called by company API internally when stats change
router.post('/metrics/:companyId', async (req, res) => {
  const { companyId } = req.params;
  const {
    total_applications,
    pending_applications,
    approved_applications,
    rejected_applications,
    total_customers
  } = req.body;

  try {
    await pool.query(
      `INSERT INTO metrics_snapshots
         (company_id, total_applications, pending_applications,
          approved_applications, rejected_applications, total_customers)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        companyId,
        total_applications || 0,
        pending_applications || 0,
        approved_applications || 0,
        rejected_applications || 0,
        total_customers || 0
      ]
    );
    res.json({
      status: 'success',
      message: 'Metrics updated',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Metrics update error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
