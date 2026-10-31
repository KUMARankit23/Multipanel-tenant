const crypto = require('crypto');

// One-time tokens HR hands to an employee: an account invitation (type 'invite') or a password
// reset (type 'reset'). Only the SHA-256 hash is stored (password_reset_tokens); the plain token
// exists only inside the link given to HR.
const TTL_DAYS = { invite: 7, reset: 1 };
const PATHS = { invite: '/accept-invite', reset: '/reset-password' };

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const linkPath = (type, token) => `${PATHS[type]}#token=${token}`;
const invitePath = (token) => linkPath('invite', token);

function newToken(type = 'invite') {
  const token = crypto.randomBytes(32).toString('base64url');
  return {
    token,
    hash: hashToken(token),
    expiresAt: new Date(Date.now() + TTL_DAYS[type] * 24 * 60 * 60 * 1000)
  };
}
const newInviteToken = () => newToken('invite');

// Revokes any unused token of this type for the user, then stores a fresh one.
// Run inside the caller's transaction.
async function issueToken(db, userId, type) {
  await db.query(
    `UPDATE password_reset_tokens SET used_at = NOW()
      WHERE user_id = $1 AND user_type = $2 AND used_at IS NULL`, [userId, type]);
  const t = newToken(type);
  await db.query(
    `INSERT INTO password_reset_tokens (user_type, user_id, token_hash, expires_at)
     VALUES ($2, $1, $3, $4)`, [userId, type, t.hash, t.expiresAt]);
  return { path: linkPath(type, t.token), expires_at: t.expiresAt };
}

const issueInvite = (db, userId) => issueToken(db, userId, 'invite');
const issueReset = (db, userId) => issueToken(db, userId, 'reset');

module.exports = { issueInvite, issueReset, newInviteToken, hashToken, invitePath, TTL_DAYS };
