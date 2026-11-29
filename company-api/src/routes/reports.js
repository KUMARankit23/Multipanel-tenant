const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireHR, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, paging } = require('../helpers/http');
const { toCsv } = require('../helpers/csv');

// Company-level reports for Corporate HR. Everything is scoped to COMPANY_ID and excludes
// employees' private drafts. Exports apply exactly the same rules as the on-screen views.
const router = express.Router();
router.use(requireAuth, requireHR);

const EXPORT_MAX_ROWS = 10000;

// Shared filter parsing: ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive) and ?status=
function filters(query, alias = '') {
  const col = (c) => (alias ? `${alias}.${c}` : c);
  const params = [COMPANY_ID];
  const conditions = [`${col('company_id')} = $1`, `${col('status')} <> 'draft'`];
  for (const [name, value] of [['from', query.from], ['to', query.to]]) {
    if (value && Number.isNaN(Date.parse(value))) return { error: `Invalid ${name} date` };
  }
  if (query.from) { params.push(query.from); conditions.push(`${col('created_at')} >= $${params.length}::date`); }
  if (query.to)   { params.push(query.to);   conditions.push(`${col('created_at')} < ($${params.length}::date + 1)`); }
  if (typeof query.status === 'string' && query.status) {
    params.push(query.status); conditions.push(`${col('status')} = $${params.length}`);
  }
  return { where: conditions.join(' AND '), params };
}

const num = (v) => (v === null || v === undefined ? null : Number(v));
const rate = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null); // percent, 1 decimal

// GET /api/reports/summary — counts, rates, amounts, participation and a monthly trend
router.get('/summary', async (req, res) => {
  const f = filters({ from: req.query.from, to: req.query.to });
  if (f.error) return fail(res, 400, 'VALIDATION_ERROR', f.error);
  try {
    // `applications` keeps its original shape for existing clients (drafts are not counted).
    const counts = await pool.query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'submitted') AS submitted,
              COUNT(*) FILTER (WHERE status = 'under_review') AS under_review,
              COUNT(*) FILTER (WHERE (decided_at IS NOT NULL AND status <> 'rejected')) AS approved,
              COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
              COUNT(*) FILTER (WHERE status = 'more_information_required') AS more_info_required,
              COUNT(*) FILTER (WHERE status = 'approved') AS awaiting_acceptance,
              COUNT(*) FILTER (WHERE status = 'disbursement_pending') AS awaiting_disbursement,
              COUNT(*) FILTER (WHERE status = 'disbursed') AS disbursed,
              COUNT(*) FILTER (WHERE status = 'completed') AS completed,
              COUNT(*) FILTER (WHERE status = 'withdrawn') AS withdrawn,
              COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
              COALESCE(SUM(loan_amount), 0) AS requested_amount,
              COALESCE(SUM(loan_amount) FILTER (WHERE (decided_at IS NOT NULL AND status <> 'rejected')), 0) AS requested_amount_on_approved,
              SUM(approved_amount) FILTER (WHERE (decided_at IS NOT NULL AND status <> 'rejected') AND status <> 'cancelled') AS approved_amount,
              COALESCE(SUM(disbursed_amount) FILTER (WHERE disbursed_at IS NOT NULL), 0) AS disbursed_amount,
              COUNT(DISTINCT customer_id) AS participating_employees
         FROM applications WHERE ${f.where}`, f.params);

    const staff = await pool.query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'active') AS active,
              COUNT(*) FILTER (WHERE status = 'invited') AS pending_invitations
         FROM customers WHERE company_id = $1`, [COMPANY_ID]);

    // Trend: applications grouped by the month they were created (status = their current status).
    // Last 12 months unless a date range was given.
    const trendWhere = req.query.from || req.query.to
      ? f.where
      : `${f.where} AND created_at >= date_trunc('month', now()) - INTERVAL '11 months'`;
    const trend = await pool.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
              COUNT(*) AS submitted,
              COUNT(*) FILTER (WHERE (decided_at IS NOT NULL AND status <> 'rejected')) AS approved,
              COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
              COALESCE(SUM(loan_amount), 0) AS requested_amount
         FROM applications WHERE ${trendWhere}
        GROUP BY 1 ORDER BY 1`, f.params);

    // The loan book: what is outstanding and what has been collected (current state, not date-filtered).
    const book = (await pool.query(
      `SELECT COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'disbursed') AS active_loans,
              COALESCE(SUM(r.principal_amount) FILTER (WHERE a.status = 'disbursed' AND r.status <> 'paid'), 0) AS outstanding_principal,
              COALESCE(SUM(r.paid_amount) FILTER (WHERE r.status = 'paid'), 0) AS collected,
              COUNT(*) FILTER (WHERE a.status = 'disbursed' AND r.status <> 'paid' AND r.due_date < CURRENT_DATE) AS overdue_installments,
              COALESCE(SUM(r.total_amount) FILTER (WHERE a.status = 'disbursed' AND r.status <> 'paid' AND r.due_date < CURRENT_DATE), 0) AS overdue_amount
         FROM repayment_installments r JOIN applications a ON a.id = r.application_id AND a.company_id = r.company_id
        WHERE r.company_id = $1`, [COMPANY_ID])).rows[0];

    const c = counts.rows[0];
    const total = parseInt(c.total, 10);
    const approved = parseInt(c.approved, 10);
    const rejected = parseInt(c.rejected, 10);
    const decided = approved + rejected;
    const activeEmployees = parseInt(staff.rows[0].active, 10);
    const participating = parseInt(c.participating_employees, 10);

    res.json({
      applications: {
        total: c.total, submitted: c.submitted, under_review: c.under_review, approved: c.approved,
        rejected: c.rejected, more_info_required: c.more_info_required,
        awaiting_acceptance: c.awaiting_acceptance, awaiting_disbursement: c.awaiting_disbursement, disbursed: c.disbursed,
        completed: c.completed, withdrawn: c.withdrawn, cancelled: c.cancelled
      },
      book: {
        active_loans: Number(book.active_loans), outstanding_principal: Number(book.outstanding_principal), collected: Number(book.collected),
        overdue_installments: Number(book.overdue_installments), overdue_amount: Number(book.overdue_amount)
      },
      total_customers: parseInt(staff.rows[0].total, 10),
      metrics: {
        decided,
        approval_rate: rate(approved, decided),       // % of decided applications (null until one is decided)
        rejection_rate: rate(rejected, decided),
        requested_amount: num(c.requested_amount),
        requested_amount_on_approved: num(c.requested_amount_on_approved),
        approved_amount: num(c.approved_amount),       // null when no approved amount has been recorded
        disbursed_amount: num(c.disbursed_amount),    // only amounts HR has confirmed as sent
        participating_employees: participating,
        active_employees: activeEmployees,
        participation_rate: rate(participating, activeEmployees),
        pending_invitations: parseInt(staff.rows[0].pending_invitations, 10)
      },
      trend: trend.rows.map(r => ({
        month: r.month, submitted: parseInt(r.submitted, 10), approved: parseInt(r.approved, 10),
        rejected: parseInt(r.rejected, 10), requested_amount: num(r.requested_amount) }))
    });
  } catch (err) {
    serverError(res, err, 'report summary');
  }
});

// GET /api/reports/applications — paginated list with filters
router.get('/applications', async (req, res) => {
  const { page, limit, offset } = paging(req.query);
  const f = filters(req.query, 'a');
  if (f.error) return fail(res, 400, 'VALIDATION_ERROR', f.error);
  try {
    const result = await pool.query(
      `SELECT a.id, a.status, a.loan_amount, a.loan_purpose, a.created_at, a.decided_at,
              c.full_name AS customer_name, c.email AS customer_email
         FROM applications a JOIN customers c ON a.customer_id = c.id
        WHERE ${f.where}
        ORDER BY a.created_at DESC
        LIMIT $${f.params.length + 1} OFFSET $${f.params.length + 2}`,
      [...f.params, limit, offset]);
    const count = await pool.query(`SELECT COUNT(*) FROM applications a WHERE ${f.where}`, f.params);
    res.json({ data: result.rows, total: parseInt(count.rows[0].count, 10), page, limit });
  } catch (err) {
    serverError(res, err, 'report applications');
  }
});

// GET /api/reports/applications/export — CSV of the same filtered set (audited)
router.get('/applications/export', async (req, res) => {
  const f = filters(req.query, 'a');
  if (f.error) return fail(res, 400, 'VALIDATION_ERROR', f.error);
  try {
    const result = await pool.query(
      `SELECT a.id, c.employee_id, c.full_name, c.email, c.department, a.loan_purpose, a.loan_amount,
              a.loan_tenure_months, a.status, a.created_at, a.decided_at
         FROM applications a JOIN customers c ON a.customer_id = c.id
        WHERE ${f.where}
        ORDER BY a.created_at DESC
        LIMIT ${EXPORT_MAX_ROWS + 1}`, f.params);
    if (result.rows.length > EXPORT_MAX_ROWS) {
      return fail(res, 413, 'EXPORT_TOO_LARGE', `More than ${EXPORT_MAX_ROWS} rows match; narrow the date range`);
    }

    const csv = toCsv(
      ['reference', 'employee_id', 'employee_name', 'email', 'department', 'purpose', 'requested_amount',
       'tenure_months', 'status', 'applied_at', 'decided_at'],
      result.rows.map(r => [r.id, r.employee_id, r.full_name, r.email, r.department, r.loan_purpose,
        r.loan_amount, r.loan_tenure_months, r.status, r.created_at, r.decided_at]));

    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'REPORT_EXPORTED',
      resourceType: 'report', detail: { report: 'applications', rows: result.rows.length,
        from: req.query.from || null, to: req.query.to || null, status: req.query.status || null }, req });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="applications.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(`﻿${csv}`);
  } catch (err) {
    serverError(res, err, 'export applications');
  }
});

module.exports = router;
