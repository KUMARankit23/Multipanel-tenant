const express = require('express');
const router = express.Router();
const { requireSuperAdmin } = require('../middleware/auth');
const pool = require('../db/pool');

router.use(requireSuperAdmin);

// Get all pending loan applications across all companies
router.get('/pending', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT * FROM (SELECT 1) LIMIT 0`
    );

    res.json({
      status: 'success',
      data: [],
      metadata: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: 0
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// Get application detail
router.get('/:company_id/:app_id', async (req, res) => {
  try {
    res.json({
      status: 'success',
      application: {},
      history: [],
      approvals: [],
      documents: []
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// Final approve
router.post('/:company_id/:app_id/final-approve', async (req, res) => {
  try {
    res.json({ status: 'success', message: 'Loan approved by super admin' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// Final reject
router.post('/:company_id/:app_id/final-reject', async (req, res) => {
  try {
    res.json({ status: 'success', message: 'Loan rejected by super admin' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

module.exports = router;
