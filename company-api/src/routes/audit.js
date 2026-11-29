const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireHR, COMPANY_ID } = require('../middleware/tenant');
const { fail, serverError, paging } = require('../helpers/http');

const router = express.Router();
router.use(requireAuth, requireHR);

// GET /api/audit — Corporate HR reads this company's audit trail (read-only; audit_log is
// append-only at the database level and no endpoint writes to it on behalf of a client).
router.get('/', async (req, res) => {
  const { action, actor_role, outcome, from, to } = req.query;
  const { page, limit, offset } = paging(req.query, { defaultLimit: 50, maxLimit: 200 });

  const conditions = ['company_id = $1'];
  const params = [COMPANY_ID];
  const add = (sql, value) => { params.push(value); conditions.push(sql.replace('?', `$${params.length}`)); };

  for (const [name, value] of [['from', from], ['to', to]]) {
    if (value && Number.isNaN(Date.parse(value))) return fail(res, 400, 'VALIDATION_ERROR', `Invalid ${name} date`);
  }
  if (typeof action === 'string' && action) add('action ILIKE ?', `%${action}%`);
  if (typeof actor_role === 'string' && actor_role) add('actor_role = ?', actor_role);
  if (typeof outcome === 'string' && outcome) add('outcome = ?', outcome);
  if (from) add('created_at >= ?', from);
  if (to) add('created_at < (?::date + 1)', to);
  const where = conditions.join(' AND ');

  try {
    const result = await pool.query(
      `SELECT l.id, l.actor_id, l.actor_role, l.action, l.resource_type, l.resource_id, l.detail,
              l.detail AS changes_json, l.outcome, l.correlation_id, l.ip_address, l.created_at,
              COALESCE(u.full_name, c.full_name) AS actor_name,
              COALESCE(u.email, c.email) AS actor_email
         FROM audit_log l
         LEFT JOIN users u ON l.actor_role = 'corporate_hr' AND u.id = l.actor_id AND u.company_id = l.company_id
         LEFT JOIN customers c ON l.actor_role = 'employee' AND c.id = l.actor_id AND c.company_id = l.company_id
        WHERE ${where.replace(/\b(company_id|action|actor_role|outcome|created_at)\b/g, 'l.$1')}
        ORDER BY l.created_at DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );
    const count = await pool.query(`SELECT COUNT(*) FROM audit_log WHERE ${where}`, params);
    res.json({ data: result.rows, total: parseInt(count.rows[0].count, 10), page, limit });
  } catch (err) {
    serverError(res, err, 'audit list');
  }
});

module.exports = router;
