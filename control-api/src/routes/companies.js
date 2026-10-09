const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const pool = require('../db/pool');
const { requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();

// All company routes require Super Admin auth
router.use(requireSuperAdmin);

// GET /api/companies — list all companies
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        c.id, c.name, c.domain, c.db_name, c.status,
        c.admin_email, c.created_at,
        ms.total_applications, ms.pending_applications,
        ms.approved_applications, ms.rejected_applications,
        ms.total_customers, ms.collected_at as metrics_at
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
    console.error('List companies error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/companies/:id — single company detail
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, domain, db_name, status, admin_email, created_at, updated_at
       FROM companies WHERE id = $1`,
      [req.params.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({
        status: 'error',
        message: 'Company not found',
        code: 'NOT_FOUND',
        timestamp: new Date().toISOString()
      });
    }
    res.json({
      status: 'success',
      data: result.rows[0],
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// POST /api/companies — create/register a new company
router.post('/', async (req, res) => {
  const { name, domain, admin_email } = req.body;

  if (!name || !domain || !admin_email) {
    return res.status(400).json({
      status: 'error',
      message: 'name, domain and admin_email are required',
      code: 'MISSING_FIELDS',
      timestamp: new Date().toISOString()
    });
  }

  // Generate company-specific DB name and JWT secret
  const safeName = name.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 20);
  const uniqueId = uuidv4().replace(/-/g, '').substring(0, 8);
  const db_name = `co_${safeName}_${uniqueId}`;
  const db_user = `user_${safeName}_${uniqueId}`;
  const db_password = uuidv4();
  const jwt_secret = uuidv4() + uuidv4(); // long random secret per company

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO companies (name, domain, db_name, db_user, db_password, jwt_secret, admin_email, created_by, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
       RETURNING id, name, domain, db_name, status, admin_email, created_at`,
      [name, domain.toLowerCase().trim(), db_name, db_user, db_password, jwt_secret, admin_email, req.admin.id]
    );

    const company = result.rows[0];

    // Audit the creation
    await client.query(
      `INSERT INTO control_audit_log (admin_id, action, target_company_id, detail, ip_address)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.admin.id, 'COMPANY_CREATED', company.id, JSON.stringify({ name, domain }), req.ip]
    );

    await client.query('COMMIT');

    res.status(201).json({
      status: 'success',
      message: 'Company registered successfully',
      data: {
        company,
        setup_info: {
          db_name,
          db_user,
          db_password,
          jwt_secret
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({
        status: 'error',
        message: 'Domain or DB name already exists',
        code: 'DUPLICATE_ENTRY',
        timestamp: new Date().toISOString()
      });
    }
    console.error('Create company error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  } finally {
    client.release();
  }
});

// PATCH /api/companies/:id — update company metadata
router.patch('/:id', async (req, res) => {
  const { name, domain, admin_email } = req.body;
  const { id } = req.params;

  try {
    const result = await pool.query(
      `UPDATE companies SET
        name = COALESCE($1, name),
        domain = COALESCE($2, domain),
        admin_email = COALESCE($3, admin_email),
        updated_at = NOW()
       WHERE id = $4
       RETURNING id, name, domain, status, admin_email, updated_at`,
      [name, domain, admin_email, id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({
        status: 'error',
        message: 'Company not found',
        code: 'NOT_FOUND',
        timestamp: new Date().toISOString()
      });
    }

    await pool.query(
      `INSERT INTO control_audit_log (admin_id, action, target_company_id, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [req.admin.id, 'COMPANY_UPDATED', id, req.ip]
    );

    res.json({
      status: 'success',
      data: result.rows[0],
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Update company error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// POST /api/companies/:id/suspend — suspend a company
router.post('/:id/suspend', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `UPDATE companies SET status = 'suspended', updated_at = NOW()
       WHERE id = $1 AND status = 'active'
       RETURNING id, name, status`,
      [id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({
        status: 'error',
        message: 'Company not found or already suspended',
        code: 'NOT_FOUND',
        timestamp: new Date().toISOString()
      });
    }

    await pool.query(
      `INSERT INTO control_audit_log (admin_id, action, target_company_id, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [req.admin.id, 'COMPANY_SUSPENDED', id, req.ip]
    );

    res.json({
      status: 'success',
      message: 'Company suspended',
      data: { company: result.rows[0] },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Suspend error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// POST /api/companies/:id/resume — re-enable a company
router.post('/:id/resume', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `UPDATE companies SET status = 'active', updated_at = NOW()
       WHERE id = $1 AND status = 'suspended'
       RETURNING id, name, status`,
      [id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({
        status: 'error',
        message: 'Company not found or not suspended',
        code: 'NOT_FOUND',
        timestamp: new Date().toISOString()
      });
    }

    await pool.query(
      `INSERT INTO control_audit_log (admin_id, action, target_company_id, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [req.admin.id, 'COMPANY_RESUMED', id, req.ip]
    );

    res.json({
      status: 'success',
      message: 'Company resumed',
      data: { company: result.rows[0] },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Resume error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
