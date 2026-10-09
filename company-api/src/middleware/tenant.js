const jwt = require('jsonwebtoken');

// TENANT GUARD — runs on every request
// Ensures the user belongs to THIS company only
// company_id is read from .env — never trusted from request body
const COMPANY_ID = process.env.COMPANY_ID;

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // Critical: token company must match THIS deployment's company
    if (payload.company_id !== COMPANY_ID) {
      return res.status(401).json({ error: 'Token not valid for this company' });
    }

    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// Customers use the same JWT but have role = 'customer'
function requireCustomer(req, res, next) {
  return requireRole('customer')(req, res, next);
}

function requireStaff(req, res, next) {
  return requireRole('company_admin', 'manager', 'officer', 'viewer')(req, res, next);
}

module.exports = { requireAuth, requireRole, requireCustomer, requireStaff, COMPANY_ID };
