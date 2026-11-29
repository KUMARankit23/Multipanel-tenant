const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireHR, COMPANY_ID } = require('../middleware/tenant');
const { serverError, paging } = require('../helpers/http');

// HR's collections view: which installments are due or overdue across this company's disbursed loans.
// Recording a payment happens on the application (POST /api/applications/:id/installments/:n/pay).
const router = express.Router();
router.use(requireAuth, requireHR);

const VIEWS = {
  overdue:  `r.status <> 'paid' AND r.due_date < CURRENT_DATE`,
  upcoming: `r.status <> 'paid' AND r.due_date >= CURRENT_DATE AND r.due_date <= CURRENT_DATE + 30`,
  missed:   `r.status = 'missed'`,
  all:      `r.status <> 'paid'`
};

// GET /api/repayments?view=overdue|upcoming|missed|all
router.get('/', async (req, res) => {
  const view = Object.hasOwn(VIEWS, req.query.view) ? req.query.view : 'overdue';
  const { page, limit, offset } = paging(req.query);
  try {
    const base = `FROM repayment_installments r
                  JOIN applications a ON a.id = r.application_id AND a.company_id = r.company_id AND a.status = 'disbursed'
                  JOIN customers c ON c.id = a.customer_id
                 WHERE r.company_id = $1`;
    const list = await pool.query(
      `SELECT r.installment_number, r.due_date, r.total_amount, r.status, (r.due_date < CURRENT_DATE) AS overdue,
              a.id AS application_id, a.reference, c.full_name, c.employee_id, c.email
         ${base} AND ${VIEWS[view]}
        ORDER BY r.due_date, a.reference, r.installment_number
        LIMIT $2 OFFSET $3`, [COMPANY_ID, limit, offset]);
    const total = await pool.query(`SELECT COUNT(*) ${base} AND ${VIEWS[view]}`, [COMPANY_ID]);

    // Book-wide figures for the header cards.
    const s = (await pool.query(
      `SELECT COUNT(DISTINCT a.id) AS active_loans,
              COALESCE(SUM(r.principal_amount) FILTER (WHERE r.status <> 'paid'), 0) AS outstanding_principal,
              COUNT(*) FILTER (WHERE r.status <> 'paid' AND r.due_date < CURRENT_DATE) AS overdue_count,
              COALESCE(SUM(r.total_amount) FILTER (WHERE r.status <> 'paid' AND r.due_date < CURRENT_DATE), 0) AS overdue_amount,
              COUNT(*) FILTER (WHERE r.status <> 'paid' AND r.due_date >= CURRENT_DATE AND r.due_date <= CURRENT_DATE + 30) AS due_30_count,
              COALESCE(SUM(r.total_amount) FILTER (WHERE r.status <> 'paid' AND r.due_date >= CURRENT_DATE AND r.due_date <= CURRENT_DATE + 30), 0) AS due_30_amount
         ${base}`, [COMPANY_ID])).rows[0];
    const n = (k) => Number(s[k]);

    res.json({
      view, data: list.rows, total: parseInt(total.rows[0].count, 10), page, limit,
      summary: { active_loans: n('active_loans'), outstanding_principal: n('outstanding_principal'), overdue_count: n('overdue_count'),
        overdue_amount: n('overdue_amount'), due_30_count: n('due_30_count'), due_30_amount: n('due_30_amount') }
    });
  } catch (err) {
    serverError(res, err, 'list repayments');
  }
});

module.exports = router;
