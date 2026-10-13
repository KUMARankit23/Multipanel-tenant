const jwt = require('jsonwebtoken');

// COMPANY ISOLATION GUARD
// Ensures user belongs to THIS company only
// company_id comes from .env — never from request
const COMPANY_ID = process.env.COMPANY_ID;

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // CRITICAL: Token company must match THIS server's company
    if (payload.company_id !== COMPANY_ID) {
      return res.status(401).json({ error: 'Token not valid for this company' });
    }

    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Role-based access control: 'corporate_admin' or 'employee'
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// Shortcut: require corporate admin role
function requireCorporateAdmin(req, res, next) {
  return requireRole('corporate_admin')(req, res, next);
}

module.exports = { requireAuth, requireRole, requireCorporateAdmin, COMPANY_ID };
