const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { requireAuth, requireRole, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');

const router = express.Router();
router.use(requireAuth);

const VALID_ROLES = ['company_admin', 'manager', 'officer', 'viewer'];

// GET /api/users — list staff (admin/manager only)
router.get('/', requireRole('company_admin', 'manager'), async (req, res) => {
  const result = await pool.query(
    `SELECT id, email, full_name, role, status, created_at FROM users WHERE company_id = $1 ORDER BY created_at`,
    [COMPANY_ID]
  );
  res.json(result.rows);
});

// POST /api/users — create staff user (admin only)
router.post('/', requireRole('company_admin'), async (req, res) => {
  const { email, password, full_name, role } = req.body;
  if (!email || !password || !full_name || !role) {
    return res.status(400).json({ error: 'email, password, full_name and role are required' });
  }
  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(', ')}` });
  }
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (company_id, email, password_hash, full_name, role, must_change_password)
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING id, email, full_name, role, status`,
      [COMPANY_ID, email.toLowerCase().trim(), hash, full_name, role]
    );
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'USER_CREATED',
      resourceType: 'user', resourceId: result.rows[0].id });
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already exists' });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/users/:id — update role or status (admin only)
router.patch('/:id', requireRole('company_admin'), async (req, res) => {
  const { role, status } = req.body;
  if (role && !VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  try {
    const result = await pool.query(
      `UPDATE users SET
        role = COALESCE($1, role),
        status = COALESCE($2, status),
        updated_at = NOW()
       WHERE id = $3 AND company_id = $4
       RETURNING id, email, full_name, role, status`,
      [role, status, req.params.id, COMPANY_ID]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'USER_UPDATED',
      resourceType: 'user', resourceId: req.params.id });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
