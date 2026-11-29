// Small response/validation helpers shared by the company-api routes.
// Error responses keep the existing { error: '<message>' } shape (the frontend reads
// response.data.error) and add a machine-readable `code`.

function fail(res, status, code, message) {
  return res.status(status).json({ error: message, code });
}

function serverError(res, err, context) {
  // Log the detail server-side only; never return it to the client.
  console.error(context ? `${context}:` : 'Unhandled error:', err);
  return fail(res, 500, 'SERVER_ERROR', 'Internal server error');
}

function paging(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isUuid(v) {
  return typeof v === 'string' && UUID_RE.test(v);
}

function isEmail(v) {
  return typeof v === 'string' && v.length <= 255 && EMAIL_RE.test(v);
}

// 8-72 chars (bcrypt ignores bytes past 72), at least one letter and one digit.
function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Password must be at least 8 characters';
  if (pw.length > 72) return 'Password must be at most 72 characters';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain at least one letter and one number';
  return null;
}

module.exports = { fail, serverError, paging, isUuid, isEmail, passwordProblem };
