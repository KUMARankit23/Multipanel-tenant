const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { requireSuperAdmin, signAdminToken } = require('../middleware/auth');

const router = express.Router();

// Records a failed sign-in (never the password). admin_id is null when the email is unknown.
async function auditFailedLogin(adminId, req) {
  try {
    await pool.query(
      'INSERT INTO control_audit_log (admin_id, action, ip_address) VALUES ($1, $2, $3)',
      [adminId, 'SUPER_ADMIN_LOGIN_FAILED', req.ip]
    );
  } catch (e) {
    console.error('failed-login audit write failed:', e.message);
  }
}

// POST /api/auth/login — Super Admin login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      status: 'error',
      message: 'Email and password are required',
      code: 'MISSING_CREDENTIALS',
      timestamp: new Date().toISOString()
    });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM super_admins WHERE email = $1 AND status = $2',
      [email.toLowerCase().trim(), 'active']
    );

    const admin = result.rows[0];
    if (!admin) {
      await auditFailedLogin(null, req);
      return res.status(401).json({
        status: 'error',
        message: 'Invalid credentials',
        code: 'INVALID_CREDENTIALS',
        timestamp: new Date().toISOString()
      });
    }

    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      await auditFailedLogin(admin.id, req);
      return res.status(401).json({
        status: 'error',
        message: 'Invalid credentials',
        code: 'INVALID_CREDENTIALS',
        timestamp: new Date().toISOString()
      });
    }

    const token = signAdminToken(admin);

    // Audit the login
    await pool.query(
      'INSERT INTO control_audit_log (admin_id, action, ip_address) VALUES ($1, $2, $3)',
      [admin.id, 'SUPER_ADMIN_LOGIN', req.ip]
    );

    res.json({
      status: 'success',
      data: {
        token,
        admin: { id: admin.id, email: admin.email, name: admin.full_name }
      },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/auth/me — get current admin profile
router.get('/me', requireSuperAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, email, full_name, status, created_at FROM super_admins WHERE id = $1',
      [req.admin.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({
        status: 'error',
        message: 'Admin not found',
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

// POST /api/auth/change-password — the signed-in Super Admin changes their own password.
// Same rule as the create-super-admin CLI: 12-72 characters. Wrong current password -> 400 (not 401),
// so the client does not mistake it for an expired session.
router.post('/change-password', requireSuperAdmin, async (req, res) => {
  const reply = (status, code, message) => res.status(status).json({ status: 'error', message, code, timestamp: new Date().toISOString() });
  const { current_password: current, new_password: next } = req.body || {};
  if (typeof current !== 'string' || !current) return reply(400, 'VALIDATION_ERROR', 'Current password is required');
  if (typeof next !== 'string' || next.length < 12 || next.length > 72) return reply(400, 'VALIDATION_ERROR', 'New password must be 12-72 characters');
  if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) return reply(400, 'VALIDATION_ERROR', 'New password must contain at least one letter and one number');
  if (next === current) return reply(400, 'VALIDATION_ERROR', 'Choose a password different from the current one');
  try {
    const row = (await pool.query('SELECT id, password_hash FROM super_admins WHERE id = $1', [req.admin.id])).rows[0];
    if (!row || !(await bcrypt.compare(current, row.password_hash))) {
      await pool.query('INSERT INTO control_audit_log (admin_id, action, ip_address) VALUES ($1, $2, $3)', [req.admin.id, 'SUPER_ADMIN_PASSWORD_CHANGE_FAILED', req.ip]);
      return reply(400, 'WRONG_PASSWORD', 'Current password is incorrect');
    }
    await pool.query('UPDATE super_admins SET password_hash = $1, updated_at = NOW() WHERE id = $2', [await bcrypt.hash(next, 12), row.id]);
    await pool.query('INSERT INTO control_audit_log (admin_id, action, ip_address) VALUES ($1, $2, $3)', [row.id, 'SUPER_ADMIN_PASSWORD_CHANGED', req.ip]);
    res.json({ status: 'success', message: 'Password changed', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Change password error:', err);
    reply(500, 'SERVER_ERROR', 'Internal server error');
  }
});

// POST /api/auth/seed — create first Super Admin (run once, disable in production)
router.post('/seed', async (req, res) => {
  const { email, password, full_name, seed_key } = req.body;

  // One-time bootstrap only: unavailable in production, and unusable unless SEED_KEY is
  // configured (an unset key must not match a missing seed_key).
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({
      status: 'error', message: 'Endpoint not found', code: 'NOT_FOUND', timestamp: new Date().toISOString()
    });
  }
  if (!process.env.SEED_KEY || typeof seed_key !== 'string' || seed_key !== process.env.SEED_KEY) {
    return res.status(403).json({
      status: 'error',
      message: 'Invalid seed key',
      code: 'INVALID_SEED_KEY',
      timestamp: new Date().toISOString()
    });
  }

  if (typeof email !== 'string' || typeof full_name !== 'string' || typeof password !== 'string' || password.length < 12 || password.length > 72) {
    return res.status(400).json({
      status: 'error', message: 'email, full_name and a password of 12-72 characters are required',
      code: 'VALIDATION_ERROR', timestamp: new Date().toISOString()
    });
  }

  try {
    const existing = await pool.query('SELECT id FROM super_admins LIMIT 1');
    if (existing.rows.length > 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Super Admin already exists',
        code: 'ALREADY_EXISTS',
        timestamp: new Date().toISOString()
      });
    }

    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      'INSERT INTO super_admins (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id, email, full_name',
      [email.toLowerCase().trim(), hash, full_name]
    );

    res.status(201).json({
      status: 'success',
      message: 'Super Admin created',
      data: { admin: result.rows[0] },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Seed error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
