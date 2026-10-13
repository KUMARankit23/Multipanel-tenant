const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const { requireAuth, requireCorporateAdmin, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');

const router = express.Router();

function issueToken(payload) {
  return jwt.sign(
    { ...payload, company_id: COMPANY_ID },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );
}

// ============================================================
// POST /api/auth/register — Employee or Corporate Admin signup
// ============================================================
router.post('/register', async (req, res) => {
  const { email, password, full_name, role } = req.body;
  
  if (!email || !password || !full_name) {
    return res.status(400).json({ error: 'email, password, full_name required' });
  }
  
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  // Only 'employee' can self-register; 'corporate_admin' must be created by super admin
  if (role && role !== 'employee') {
    return res.status(400).json({ error: 'Employees can only register as employees' });
  }

  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (company_id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, full_name, role, created_at`,
      [COMPANY_ID, email.toLowerCase().trim(), hash, full_name, 'employee']
    );

    const user = result.rows[0];
    const token = issueToken({ id: user.id, email: user.email, role: 'employee', name: user.full_name });
    
    await writeAudit({
      action: 'EMPLOYEE_REGISTERED',
      resourceType: 'user',
      resourceId: user.id
    });

    res.status(201).json({ token, user: { ...user, role: 'employee' } });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Email already registered' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================================
// POST /api/auth/login — Employee or Staff login
// ============================================================
router.post('/login', async (req, res) => {
  const { email, password, user_type = 'customer' } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password required' });
  }

  try {
    let user, role;

    // Try staff first if user_type is 'staff'
    if (user_type === 'staff') {
      const r = await pool.query(
        `SELECT id, email, password_hash, full_name, role, status FROM users
         WHERE email = $1 AND company_id = $2`,
        [email.toLowerCase().trim(), COMPANY_ID]
      );
      user = r.rows[0];
      role = user?.role;
    } else {
      // Employee/customer login
      const r = await pool.query(
        `SELECT id, email, password_hash, full_name, status FROM customers
         WHERE email = $1 AND company_id = $2`,
        [email.toLowerCase().trim(), COMPANY_ID]
      );
      user = r.rows[0];
      role = 'customer';
    }

    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = issueToken({ 
      id: user.id, 
      email: user.email, 
      role: role, 
      name: user.full_name 
    });

    await writeAudit({
      action: 'LOGIN',
      resourceType: 'user',
      resourceId: user.id
    });

    res.json({ 
      token, 
      user: { 
        id: user.id, 
        email: user.email, 
        name: user.full_name, 
        role: role 
      } 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================================
// GET /api/auth/me — Get current user profile
// ============================================================
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, email, full_name, role, status, created_at FROM users 
       WHERE id = $1 AND company_id = $2`,
      [req.user.id, COMPANY_ID]
    );

    res.json(result.rows[0] || {});
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
