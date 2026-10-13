const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, COMPANY_ID } = require('../middleware/tenant');

const router = express.Router();
router.use(requireAuth, requireRole('company_admin', 'manager', 'officer', 'viewer'));

// GET /api/audit — company admin views their own company's audit log
router.get('/', async (req, res) => {
  const { action, from, to, page = 1, limit = 50 } = req.query;
  const offset = (page - 1) * limit;
  try {
    let conditions = [`company_id = $1`];
    let params = [COMPANY_ID];
    let i = 2;
    if (action) { conditions.push(`action = $${i++}`); params.push(action); }
    if (from)   { conditions.push(`created_at >= $${i++}`); params.push(from); }
    if (to)     { conditions.push(`created_at <= $${i++}`); params.push(to); }
    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(
      `SELECT id, actor_id, actor_role, action, resource_type, resource_id, changes_json, created_at
       FROM audit_logs
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT $${i++} OFFSET $${i++}`,
      params
    );
    res.json({ data: result.rows, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
