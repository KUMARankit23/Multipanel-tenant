const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

const JWT_ISSUER = 'indi-rupee-control-api';
const JWT_AUDIENCE = 'indi-rupee-control-plane';

const err = (res, status, code, message) => res.status(status).json({
  status: 'error', message, code, timestamp: new Date().toISOString()
});

function signAdminToken(admin) {
  return jwt.sign(
    { id: admin.id, email: admin.email, role: 'super_admin', name: admin.full_name },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '8h', issuer: JWT_ISSUER, audience: JWT_AUDIENCE }
  );
}

// Verifies the control-plane token, then re-checks the admin row so a suspended or
// removed admin loses access immediately (instead of at token expiry).
async function requireSuperAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return err(res, 401, 'UNAUTHORIZED', 'Unauthorized - missing or invalid token');
  }

  let payload;
  try {
    payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET,
      { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE });
  } catch {
    return err(res, 401, 'INVALID_TOKEN', 'Invalid or expired token');
  }
  if (payload.role !== 'super_admin') return err(res, 403, 'FORBIDDEN', 'Forbidden - super admin only');

  try {
    const r = await pool.query('SELECT id, email, full_name, status FROM super_admins WHERE id = $1', [payload.id]);
    const admin = r.rows[0];
    if (!admin || admin.status !== 'active') return err(res, 401, 'ACCOUNT_INACTIVE', 'Account is not active');
    req.admin = { ...payload, email: admin.email, name: admin.full_name };
    next();
  } catch (e) {
    console.error('requireSuperAdmin lookup failed:', e.message);
    return err(res, 500, 'SERVER_ERROR', 'Internal server error');
  }
}

module.exports = { requireSuperAdmin, signAdminToken };
