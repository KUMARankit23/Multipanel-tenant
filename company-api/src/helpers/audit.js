const pool = require('../db/pool');
const { COMPANY_ID } = require('../middleware/tenant');
const { isUuid } = require('./http');

const SENSITIVE_KEY = /pass(word)?|token|secret|authorization|jwt|otp/i;

function scrub(detail) {
  if (!detail || typeof detail !== 'object') return detail;
  const out = Array.isArray(detail) ? [] : {};
  for (const [k, v] of Object.entries(detail)) {
    out[k] = SENSITIVE_KEY.test(k) ? '[redacted]' : scrub(v);
  }
  return out;
}

// Appends to audit_log (append-only: a DB trigger rejects UPDATE/DELETE).
// Pass `client` to write inside the caller's transaction. Pass `req` to record
// the caller's IP and the request correlation id.
async function writeAudit({ actorId, actorRole, action, resourceType, resourceId, detail, outcome = 'success', req, client }) {
  const db = client || pool;
  const extra = { ...(detail || {}) };
  let resourceUuid = null;
  if (resourceId) {
    if (isUuid(String(resourceId))) resourceUuid = resourceId;
    else extra.resource_ref = String(resourceId);
  }
  const finalDetail = Object.keys(extra).length ? JSON.stringify(scrub(extra)) : null;

  const run = () => db.query(
    `INSERT INTO audit_log
       (company_id, actor_id, actor_role, action, resource_type, resource_id, detail, ip_address, outcome, correlation_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [COMPANY_ID, actorId || null, actorRole || null, action, resourceType || null, resourceUuid,
     finalDetail, req?.ip || null, outcome, req?.id || null]
  );

  // Inside a transaction a failed audit write must abort the transaction.
  if (client) return run();
  try { await run(); } catch (err) { console.error('audit write failed:', err.message); }
}

module.exports = { writeAudit };
