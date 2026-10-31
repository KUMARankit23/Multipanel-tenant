const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

// COMPANY ISOLATION GUARD
// COMPANY_ID and JWT_SECRET come from this process's environment, never from the request.
// A token is only valid here if it was signed with this company's secret and was issued
// for this company (audience).
const COMPANY_ID = process.env.COMPANY_ID;

// The only two roles inside a company database. Super Admin exists only in the control plane.
const ROLES = Object.freeze({ EMPLOYEE: 'employee', HR: 'corporate_hr' });

const JWT_ISSUER = 'indi-rupee-company-api';
const JWT_OPTIONS = { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: COMPANY_ID };

function signToken(payload) {
  return jwt.sign(
    { ...payload, company_id: COMPANY_ID },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '8h', issuer: JWT_ISSUER, audience: COMPANY_ID }
  );
}

const deny = (res, status, code, message) => res.status(status).json({ error: message, code });

// Verifies the token, then re-reads the account so a deactivated/suspended user loses
// access immediately and the role always comes from the database, not the token.
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return deny(res, 401, 'UNAUTHORIZED', 'Unauthorized');

  let payload;
  try {
    payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET, JWT_OPTIONS);
  } catch {
    return deny(res, 401, 'INVALID_TOKEN', 'Invalid or expired token');
  }
  if (payload.company_id !== COMPANY_ID) return deny(res, 401, 'INVALID_TOKEN', 'Token not valid for this company');

  // Fixed table names only — never derived from request data.
  let sql;
  if (payload.role === ROLES.HR) {
    sql = `SELECT id, email, full_name, status::text AS status, role FROM users
            WHERE id = $1 AND company_id = $2 AND role = 'corporate_hr'`;
  } else if (payload.role === ROLES.EMPLOYEE) {
    sql = `SELECT id, email, full_name, status::text AS status, 'employee' AS role FROM customers
            WHERE id = $1 AND company_id = $2`;
  } else {
    return deny(res, 401, 'INVALID_TOKEN', 'Invalid or expired token');
  }

  try {
    const r = await pool.query(sql, [payload.id, COMPANY_ID]);
    const account = r.rows[0];
    if (!account || account.status !== 'active') return deny(res, 401, 'ACCOUNT_INACTIVE', 'Account is not active');
    req.user = { id: account.id, email: account.email, name: account.full_name, role: account.role, company_id: COMPANY_ID };
    next();
  } catch (err) {
    console.error('requireAuth lookup failed:', err.message);
    return deny(res, 500, 'SERVER_ERROR', 'Internal server error');
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return deny(res, 401, 'UNAUTHORIZED', 'Unauthorized');
    if (!roles.includes(req.user.role)) return deny(res, 403, 'FORBIDDEN', 'You are not authorized to perform this action');
    next();
  };
}

const requireHR = requireRole(ROLES.HR);
const requireEmployee = requireRole(ROLES.EMPLOYEE);

module.exports = { requireAuth, requireRole, requireHR, requireEmployee, signToken, ROLES, COMPANY_ID };
