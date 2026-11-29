const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { requireAuth, requireHR, ROLES, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, isUuid, isEmail, passwordProblem } = require('../helpers/http');

// Corporate HR accounts of this company. There is a single HR role; the only thing HR can
// change on another HR account is whether it is active.
const router = express.Router();
router.use(requireAuth, requireHR);

const SETTABLE_STATUSES = ['active', 'inactive', 'suspended'];

// GET /api/users
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, email, full_name, role, status::text AS status, created_at
         FROM users WHERE company_id = $1 AND role = 'corporate_hr' ORDER BY created_at`,
      [COMPANY_ID]
    );
    res.json(result.rows);
  } catch (err) {
    serverError(res, err, 'list users');
  }
});

// POST /api/users — create another Corporate HR account
router.post('/', async (req, res) => {
  const { email, password, full_name } = req.body || {};
  if (!isEmail(email) || typeof full_name !== 'string' || !full_name.trim() || full_name.length > 255) {
    return fail(res, 400, 'VALIDATION_ERROR', 'A valid email and full_name are required');
  }
  const pwProblem = passwordProblem(password);
  if (pwProblem) return fail(res, 400, 'VALIDATION_ERROR', pwProblem);

  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (company_id, email, password_hash, full_name, role, must_change_password)
       VALUES ($1, $2, $3, $4, 'corporate_hr', true)
       RETURNING id, email, full_name, role, status::text AS status`,
      [COMPANY_ID, email.toLowerCase().trim(), hash, full_name.trim()]
    );
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'USER_CREATED',
      resourceType: 'user', resourceId: result.rows[0].id, req });
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'EMAIL_EXISTS', 'Email already exists');
    serverError(res, err, 'create user');
  }
});

// PATCH /api/users/:id — activate / deactivate another HR account (never your own)
router.patch('/:id', async (req, res) => {
  const { status } = req.body || {};
  if (!SETTABLE_STATUSES.includes(status)) {
    return fail(res, 400, 'VALIDATION_ERROR', `status must be one of: ${SETTABLE_STATUSES.join(', ')}`);
  }
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'User not found');
  if (req.params.id === req.user.id) return fail(res, 400, 'FORBIDDEN_SELF_CHANGE', 'You cannot change your own account status');

  try {
    const result = await pool.query(
      `UPDATE users SET status = $1, updated_at = NOW()
        WHERE id = $2 AND company_id = $3 AND role = 'corporate_hr'
        RETURNING id, email, full_name, role, status::text AS status`,
      [status, req.params.id, COMPANY_ID]
    );
    if (!result.rows[0]) return fail(res, 404, 'NOT_FOUND', 'User not found');
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'USER_STATUS_CHANGED',
      resourceType: 'user', resourceId: req.params.id, detail: { status }, req });
    res.json(result.rows[0]);
  } catch (err) {
    serverError(res, err, 'update user');
  }
});

module.exports = router;
