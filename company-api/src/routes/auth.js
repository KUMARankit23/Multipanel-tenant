const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const { requireAuth, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');

const router = express.Router();

function issueToken(payload) {
  return jwt.sign(
    { ...payload, company_id: COMPANY_ID },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

// POST /api/auth/register — employee self-registration
router.post('/register', async (req, res) => {
  const { email, password, full_name, phone, address, employee_id, department, designation, monthly_salary, date_of_birth, pan_number } = req.body;
  if (!email || !password || !full_name) {
    return res.status(400).json({ error: 'email, password and full_name are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO customers (company_id, email, password_hash, full_name, phone, address,
         employee_id, department, designation, monthly_salary, date_of_birth, pan_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING id, email, full_name, phone, employee_id, department, designation, monthly_salary, created_at`,
      [COMPANY_ID, email.toLowerCase().trim(), hash, full_name, phone||null, address||null,
       employee_id||null, department||null, designation||null, monthly_salary||null, date_of_birth||null, pan_number||null]
    );
    const customer = result.rows[0];
    const token = issueToken({ id: customer.id, email: customer.email, role: 'customer', name: customer.full_name });
    await writeAudit({ action: 'EMPLOYEE_REGISTERED', resourceType: 'customer', resourceId: customer.id, detail: { department, designation } });
    res.status(201).json({ token, user: { ...customer, role: 'customer' } });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/login — customer or staff login
router.post('/login', async (req, res) => {
  const { email, password, user_type = 'customer' } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' });

  try {
    let user, role;

    if (user_type === 'staff') {
      const r = await pool.query(
        `SELECT id, email, password_hash, full_name, role, status FROM users
         WHERE email = $1 AND company_id = $2`,
        [email.toLowerCase().trim(), COMPANY_ID]
      );
      user = r.rows[0];
      role = user?.role;
    } else {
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
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const token = issueToken({ id: user.id, email: user.email, role, name: user.full_name });
    await writeAudit({ actorId: user.id, actorRole: role, action: 'LOGIN' });
    res.json({ token, user: { id: user.id, email: user.email, name: user.full_name, role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    if (req.user.role === 'customer') {
      const r = await pool.query(
        `SELECT id, email, full_name, phone, address, employee_id, department, designation,
                monthly_salary, date_of_birth, pan_number, created_at
         FROM customers WHERE id = $1 AND company_id = $2`,
        [req.user.id, COMPANY_ID]
      );
      return res.json({ ...r.rows[0], role: 'customer' } || {});
    }
    const r = await pool.query(
      `SELECT id, email, full_name, role, status FROM users WHERE id = $1 AND company_id = $2`,
      [req.user.id, COMPANY_ID]
    );
    res.json(r.rows[0] || {});
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
