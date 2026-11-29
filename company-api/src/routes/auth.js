const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { requireAuth, signToken, ROLES, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, isEmail, passwordProblem } = require('../helpers/http');
const loginGuard = require('../helpers/loginGuard');
const { hashToken } = require('../helpers/invites');

const router = express.Router();

// Compared against when the account does not exist, so response time does not reveal
// whether an email is registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// ============================================================
// POST /api/auth/register — employee self-registration.
// Corporate HR accounts can only be created by an existing HR user (POST /api/users).
// The company is this API's configured company, never a client-supplied value.
// ============================================================
router.post('/register', async (req, res) => {
  const { email, password, full_name, phone } = req.body || {};

  if (!isEmail(email) || typeof full_name !== 'string' || !full_name.trim() || full_name.length > 255) {
    return fail(res, 400, 'VALIDATION_ERROR', 'A valid email and full_name are required');
  }
  const pwProblem = passwordProblem(password);
  if (pwProblem) return fail(res, 400, 'VALIDATION_ERROR', pwProblem);
  if (phone != null && (typeof phone !== 'string' || phone.length > 30)) {
    return fail(res, 400, 'VALIDATION_ERROR', 'Invalid phone number');
  }

  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO customers (company_id, email, password_hash, full_name, phone, status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       RETURNING id, email, full_name, created_at`,
      [COMPANY_ID, email.toLowerCase().trim(), hash, full_name.trim(), phone ? phone.trim() : null]
    );
    const row = result.rows[0];

    await writeAudit({ actorId: row.id, actorRole: ROLES.EMPLOYEE, action: 'EMPLOYEE_REGISTERED',
      resourceType: 'employee', resourceId: row.id, req });

    const token = signToken({ id: row.id, email: row.email, role: ROLES.EMPLOYEE, name: row.full_name });
    res.status(201).json({
      token,
      user: { id: row.id, email: row.email, name: row.full_name, role: ROLES.EMPLOYEE }
    });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'EMAIL_EXISTS', 'Email already registered');
    serverError(res, err, 'register');
  }
});

// ============================================================
// POST /api/auth/login
//   user_type 'staff'    -> Corporate HR (users table)
//   anything else        -> Employee (customers table)
// ============================================================
router.post('/login', async (req, res) => {
  const { email, password, user_type } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return fail(res, 400, 'VALIDATION_ERROR', 'email and password required');
  }
  const normalizedEmail = email.toLowerCase().trim();

  if (loginGuard.isLocked(normalizedEmail, req.ip)) {
    return fail(res, 429, 'TOO_MANY_ATTEMPTS', 'Too many failed attempts. Try again in 15 minutes.');
  }

  try {
    const isStaff = user_type === 'staff';
    const role = isStaff ? ROLES.HR : ROLES.EMPLOYEE;
    const r = isStaff
      ? await pool.query(
          `SELECT id, email, password_hash, full_name, status::text AS status, must_change_password FROM users
            WHERE email = $1 AND company_id = $2 AND role = 'corporate_hr'`,
          [normalizedEmail, COMPANY_ID])
      : await pool.query(
          `SELECT id, email, password_hash, full_name, status::text AS status FROM customers
            WHERE email = $1 AND company_id = $2`,
          [normalizedEmail, COMPANY_ID]);
    const user = r.rows[0];

    const valid = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !valid || user.status !== 'active') {
      loginGuard.recordFailure(normalizedEmail, req.ip);
      await writeAudit({ actorId: user?.id, actorRole: role, action: 'LOGIN_FAILED', resourceType: 'user',
        resourceId: user?.id, outcome: 'failure', detail: { user_type: role }, req });
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid credentials');
    }

    loginGuard.recordSuccess(normalizedEmail, req.ip);
    const token = signToken({ id: user.id, email: user.email, role, name: user.full_name });
    await writeAudit({ actorId: user.id, actorRole: role, action: 'LOGIN', resourceType: 'user', resourceId: user.id, req });

    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.full_name, role },
      must_change_password: !!user.must_change_password
    });
  } catch (err) {
    serverError(res, err, 'login');
  }
});

// ============================================================
// POST /api/auth/accept-invite — an employee invited by HR sets their password.
// The token is single-use, expires after 7 days and is stored only as a hash. The company is
// the one this API serves; nothing in the request selects it.
// ============================================================
router.post('/accept-invite', async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) {
    return fail(res, 400, 'INVALID_INVITE', 'This invitation link is invalid or has expired');
  }
  const problem = passwordProblem(password);
  if (problem) return fail(res, 400, 'VALIDATION_ERROR', problem);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Single-use: consume the token and activate the account in one transaction.
    const consumed = await client.query(
      `UPDATE password_reset_tokens SET used_at = NOW()
        WHERE token_hash = $1 AND user_type = 'invite' AND used_at IS NULL AND expires_at > NOW()
        RETURNING user_id`, [hashToken(token)]);
    if (!consumed.rows[0]) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'INVALID_INVITE', 'This invitation link is invalid or has expired');
    }
    const hash = await bcrypt.hash(password, 12);
    const user = await client.query(
      `UPDATE customers SET password_hash = $1, status = 'active', updated_at = NOW()
        WHERE id = $2 AND company_id = $3 AND status = 'invited'
        RETURNING id, email, full_name`, [hash, consumed.rows[0].user_id, COMPANY_ID]);
    if (!user.rows[0]) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'INVALID_INVITE', 'This invitation link is invalid or has expired');
    }
    const u = user.rows[0];
    await writeAudit({ actorId: u.id, actorRole: ROLES.EMPLOYEE, action: 'INVITE_ACCEPTED',
      resourceType: 'employee', resourceId: u.id, req, client });
    await client.query('COMMIT');
    res.json({
      token: signToken({ id: u.id, email: u.email, role: ROLES.EMPLOYEE, name: u.full_name }),
      user: { id: u.id, email: u.email, name: u.full_name, role: ROLES.EMPLOYEE }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'accept invite');
  } finally {
    client.release();
  }
});

// ============================================================
// POST /api/auth/reset-password — an employee sets a new password using a one-time link that HR issued.
// Single-use, expires after 24 hours, stored only as a hash. Only active accounts can use it.
// ============================================================
router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) {
    return fail(res, 400, 'INVALID_RESET', 'This reset link is invalid or has expired');
  }
  const problem = passwordProblem(password);
  if (problem) return fail(res, 400, 'VALIDATION_ERROR', problem);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const consumed = await client.query(
      `UPDATE password_reset_tokens SET used_at = NOW()
        WHERE token_hash = $1 AND user_type = 'reset' AND used_at IS NULL AND expires_at > NOW()
        RETURNING user_id`, [hashToken(token)]);
    if (!consumed.rows[0]) { await client.query('ROLLBACK'); return fail(res, 400, 'INVALID_RESET', 'This reset link is invalid or has expired'); }
    const hash = await bcrypt.hash(password, 12);
    const user = await client.query(
      `UPDATE customers SET password_hash = $1, updated_at = NOW()
        WHERE id = $2 AND company_id = $3 AND status = 'active' RETURNING id, email, full_name`,
      [hash, consumed.rows[0].user_id, COMPANY_ID]);
    if (!user.rows[0]) { await client.query('ROLLBACK'); return fail(res, 400, 'INVALID_RESET', 'This reset link is invalid or has expired'); }
    const u = user.rows[0];
    await writeAudit({ actorId: u.id, actorRole: ROLES.EMPLOYEE, action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'employee', resourceId: u.id, req, client });
    await client.query('COMMIT');
    res.json({ message: 'Password updated. You can now sign in.' });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'reset password');
  } finally {
    client.release();
  }
});

// ============================================================
// POST /api/auth/change-password — signed-in user changes their own password.
// Clears the must_change_password flag set on provisioned / reset HR accounts.
// ============================================================
router.post('/change-password', requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (typeof current_password !== 'string' || typeof new_password !== 'string') {
    return fail(res, 400, 'VALIDATION_ERROR', 'current_password and new_password are required');
  }
  const problem = passwordProblem(new_password);
  if (problem) return fail(res, 400, 'VALIDATION_ERROR', problem);
  if (new_password === current_password) return fail(res, 400, 'VALIDATION_ERROR', 'New password must be different');

  const table = req.user.role === ROLES.HR ? 'users' : 'customers'; // fixed names, not request data
  try {
    const r = await pool.query(`SELECT password_hash FROM ${table} WHERE id = $1 AND company_id = $2`, [req.user.id, COMPANY_ID]);
    if (!r.rows[0] || !(await bcrypt.compare(current_password, r.rows[0].password_hash))) {
      await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'PASSWORD_CHANGE_FAILED',
        resourceType: 'user', resourceId: req.user.id, outcome: 'failure', req });
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }
    const hash = await bcrypt.hash(new_password, 12);
    const flag = table === 'users' ? ', must_change_password = false' : '';
    await pool.query(`UPDATE ${table} SET password_hash = $1${flag}, updated_at = NOW() WHERE id = $2 AND company_id = $3`,
      [hash, req.user.id, COMPANY_ID]);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'PASSWORD_CHANGED',
      resourceType: 'user', resourceId: req.user.id, req });
    res.json({ message: 'Password changed' });
  } catch (err) {
    serverError(res, err, 'change password');
  }
});

// ============================================================
// GET /api/auth/me
// ============================================================
router.get('/me', requireAuth, async (req, res) => {
  try {
    const sql = req.user.role === ROLES.HR
      ? `SELECT id, email, full_name, role, status::text AS status, created_at FROM users WHERE id = $1 AND company_id = $2`
      : `SELECT id, email, full_name, 'employee' AS role, status::text AS status, created_at FROM customers WHERE id = $1 AND company_id = $2`;
    const result = await pool.query(sql, [req.user.id, COMPANY_ID]);
    res.json(result.rows[0] || {});
  } catch (err) {
    serverError(res, err, 'me');
  }
});

module.exports = router;
