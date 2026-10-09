const pool = require('../db/pool');
const { COMPANY_ID } = require('../middleware/tenant');

async function writeAudit({ actorId, actorRole, action, resourceType, resourceId, detail, ip, client }) {
  const db = client || pool;
  await db.query(
    `INSERT INTO audit_log (company_id, actor_id, actor_role, action, resource_type, resource_id, detail, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [COMPANY_ID, actorId || null, actorRole || null, action, resourceType || null, resourceId || null,
     detail ? JSON.stringify(detail) : null, ip || null]
  );
}

module.exports = { writeAudit };
