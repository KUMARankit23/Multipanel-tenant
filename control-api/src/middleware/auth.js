const jwt = require('jsonwebtoken');

function requireSuperAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'error',
      message: 'Unauthorized - missing or invalid token',
      code: 'UNAUTHORIZED',
      timestamp: new Date().toISOString()
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== 'super_admin') {
      return res.status(403).json({
        status: 'error',
        message: 'Forbidden - super admin only',
        code: 'FORBIDDEN',
        timestamp: new Date().toISOString()
      });
    }
    req.admin = payload;
    next();
  } catch (err) {
    return res.status(401).json({
      status: 'error',
      message: 'Invalid or expired token',
      code: 'INVALID_TOKEN',
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = { requireSuperAdmin };
