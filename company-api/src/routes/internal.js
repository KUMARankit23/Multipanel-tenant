const crypto = require('crypto');
const express = require('express');
const pool = require('../db/pool');
const { COMPANY_ID } = require('../middleware/tenant');
const { fail, serverError } = require('../helpers/http');

// Service-to-service endpoint read by the control plane (Super Admin dashboard).
// It returns aggregate counts only — never names, emails, documents or any per-person row —
// so central visibility does not mean centralising personal data.
//
// Authenticated with a shared secret: INTERNAL_METRICS_KEY in this process's environment, sent by
// the control plane as the `x-internal-key` header. Without the variable the endpoint does not exist.
const router = express.Router();

function keyValid(req) {
  const expected = process.env.INTERNAL_METRICS_KEY;
  const provided = req.headers['x-internal-key'];
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.use((req, res, next) => {
  if (!process.env.INTERNAL_METRICS_KEY) return fail(res, 404, 'NOT_FOUND', 'Not found');
  if (!keyValid(req)) return fail(res, 401, 'UNAUTHORIZED', 'Unauthorized');
  next();
});

const int = (v) => parseInt(v, 10) || 0;

// GET /internal/metrics
router.get('/metrics', async (req, res) => {
  try {
    const a = (await pool.query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status IN ('submitted', 'under_review', 'more_information_required')) AS pending,
              COUNT(*) FILTER (WHERE decided_at IS NOT NULL AND status <> 'rejected') AS approved,
              COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
              COUNT(*) FILTER (WHERE status = 'disbursed') AS active_loans,
              COUNT(*) FILTER (WHERE status = 'completed') AS completed_loans,
              COALESCE(SUM(disbursed_amount) FILTER (WHERE disbursed_at IS NOT NULL), 0) AS disbursed_amount,
              COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') AS last_30_days
         FROM applications WHERE company_id = $1 AND status <> 'draft'`, [COMPANY_ID])).rows[0];

    const e = (await pool.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'active') AS active, COUNT(*) AS total
         FROM customers WHERE company_id = $1`, [COMPANY_ID])).rows[0];

    const book = (await pool.query(
      `SELECT COALESCE(SUM(r.principal_amount) FILTER (WHERE a.status = 'disbursed' AND r.status <> 'paid'), 0) AS outstanding_principal,
              COUNT(*) FILTER (WHERE a.status = 'disbursed' AND r.status <> 'paid' AND r.due_date < CURRENT_DATE) AS overdue_installments
         FROM repayment_installments r JOIN applications a ON a.id = r.application_id AND a.company_id = r.company_id
        WHERE r.company_id = $1`, [COMPANY_ID])).rows[0];

    res.json({
      company_id: COMPANY_ID,
      collected_at: new Date().toISOString(),
      total_applications: int(a.total),
      pending_applications: int(a.pending),
      approved_applications: int(a.approved),
      rejected_applications: int(a.rejected),
      applications_last_30_days: int(a.last_30_days),
      active_loans: int(a.active_loans),
      completed_loans: int(a.completed_loans),
      disbursed_amount: Number(a.disbursed_amount),
      outstanding_principal: Number(book.outstanding_principal),
      overdue_installments: int(book.overdue_installments),
      total_customers: int(e.active),
      registered_employees: int(e.total),
    });
  } catch (err) {
    serverError(res, err, 'internal metrics');
  }
});

module.exports = router;
