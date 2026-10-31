const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireEmployee, COMPANY_ID } = require('../middleware/tenant');
const { fail, serverError, paging, isUuid } = require('../helpers/http');

// An employee's own notifications. The owner is always the authenticated employee.
const router = express.Router();
router.use(requireAuth, requireEmployee);

// GET /api/notifications?unread=true
router.get('/', async (req, res) => {
  const { page, limit, offset } = paging(req.query, { defaultLimit: 20 });
  const unreadOnly = req.query.unread === 'true';
  try {
    const where = `customer_id = $1 AND company_id = $2${unreadOnly ? ' AND read_at IS NULL' : ''}`;
    const list = await pool.query(
      `SELECT id, application_id, type, title, body, read_at, created_at FROM notifications
        WHERE ${where} ORDER BY created_at DESC LIMIT $3 OFFSET $4`, [req.user.id, COMPANY_ID, limit, offset]);
    const unread = await pool.query(
      `SELECT COUNT(*) FROM notifications WHERE customer_id = $1 AND company_id = $2 AND read_at IS NULL`, [req.user.id, COMPANY_ID]);
    res.json({ data: list.rows, unread: parseInt(unread.rows[0].count, 10), page, limit });
  } catch (err) {
    serverError(res, err, 'list notifications');
  }
});

// POST /api/notifications/read-all
router.post('/read-all', async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE notifications SET read_at = NOW() WHERE customer_id = $1 AND company_id = $2 AND read_at IS NULL`,
      [req.user.id, COMPANY_ID]);
    res.json({ updated: r.rowCount });
  } catch (err) {
    serverError(res, err, 'read all notifications');
  }
});

// POST /api/notifications/:id/read
router.post('/:id/read', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Notification not found');
  try {
    const r = await pool.query(
      `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
        WHERE id = $1 AND customer_id = $2 AND company_id = $3 RETURNING id`, [req.params.id, req.user.id, COMPANY_ID]);
    if (!r.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Notification not found');
    res.json({ id: r.rows[0].id });
  } catch (err) {
    serverError(res, err, 'read notification');
  }
});

module.exports = router;
