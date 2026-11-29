const express = require('express');
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');
const { requireAuth, requireRole, ROLES, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, paging, isUuid } = require('../helpers/http');
const { notify } = require('../helpers/notify');
const { monthlyEmi, buildSchedule, addMonths, policyProblems, emiToIncomePercent } = require('../helpers/loan');
const { loadPolicy } = require('./policy');

const router = express.Router();
router.use(requireAuth);

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// ---------------------------------------------------------------------------------------------
// Lifecycle
//
//  draft -> submitted -> under_review -> approved -> disbursement_pending -> disbursed -> completed
//                  \          \             \              \
//                   `-- more_information_required (back to submitted)
//        under_review -> rejected            approved/disbursement_pending -> cancelled (HR)
//        any step before disbursement -> withdrawn (employee)
//
//  approved             HR has decided and recorded the offer terms; the employee must accept them
//  disbursement_pending the employee accepted; HR must confirm the funds were sent
//  disbursed            HR confirmed (with a payment reference); the repayment schedule exists
//  completed            every installment has been recorded as paid
// ---------------------------------------------------------------------------------------------
const TRANSITIONS = {
  draft:                     ['submitted'],
  submitted:                 ['under_review', 'more_information_required', 'withdrawn'],
  under_review:              ['approved', 'rejected', 'more_information_required', 'withdrawn'],
  more_information_required: ['submitted', 'withdrawn'],
  approved:                  ['disbursement_pending', 'withdrawn', 'cancelled'],
  disbursement_pending:      ['disbursed', 'withdrawn', 'cancelled'],
  disbursed:                 ['completed'],
  completed: [], rejected: [], withdrawn: [], cancelled: []
};
const EMPLOYEE_EDITABLE = ['draft', 'more_information_required'];
const EMPLOYEE_WITHDRAWABLE = ['submitted', 'under_review', 'more_information_required', 'approved', 'disbursement_pending'];
const DISBURSEMENT_METHODS = ['bank_transfer', 'payroll', 'cheque', 'other'];

// HR decisions. Each is a dedicated business action; there is no generic "set status".
const HR_ACTIONS = {
  review:       { to: 'under_review' },
  approve:      { to: 'approved', decision: true, terms: true },
  reject:       { to: 'rejected', decision: true, reasonRequired: true },
  more_info:    { to: 'more_information_required', reasonRequired: true },
  revise_terms: { to: 'approved', terms: true, sameStatus: 'approved' },   // change the offer before the employee accepts
  cancel:       { to: 'cancelled', reasonRequired: true, closes: true }
};
const MIN_REASON = 5;

const EMPLOYEE_MESSAGES = {
  under_review:              { type: 'application_under_review', title: 'Your application is under review' },
  approved:                  { type: 'application_approved',     title: 'Your application was approved - please review the offer' },
  rejected:                  { type: 'application_rejected',     title: 'Your application was not approved' },
  more_information_required: { type: 'application_more_info',    title: 'More information is needed on your application' },
  cancelled:                 { type: 'application_cancelled',    title: 'Your loan offer was cancelled by your employer' }
};

const REQUIRED_DOCUMENT_TYPES = [['salary_slip', 'a salary slip'], ['identity_proof', 'an identity proof']];

const money = (v, label, { min = 0, max = 1e9, positive = false } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (positive && n <= 0)) return { error: `${label} must be ${positive ? 'a positive' : 'a non-negative'} number` };
  return { value: n };
};
const blank = (v) => v === undefined || v === null || v === '';
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

async function addHistory(client, app, to, user, note) {
  await client.query(
    `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [COMPANY_ID, app.id, app.status, to, user.id, user.role === ROLES.HR ? ROLES.HR : ROLES.EMPLOYEE, note || null]);
}

// Fields an employee can set on their own application (draft / info-requested).
function validateLoanFields(body, { requireAll }) {
  const out = {};
  const src = body || {};

  if (!blank(src.loan_amount)) {
    const r = money(src.loan_amount, 'loan_amount', { positive: true });
    if (r.error) return r; out.loan_amount = r.value;
  } else if (requireAll) return { error: 'loan_amount and loan_purpose are required' };

  if (!blank(src.loan_purpose)) {
    if (typeof src.loan_purpose !== 'string' || src.loan_purpose.trim().length < 3 || src.loan_purpose.length > 500) {
      return { error: 'loan_purpose must be between 3 and 500 characters' };
    }
    out.loan_purpose = src.loan_purpose.trim();
  } else if (requireAll) return { error: 'loan_amount and loan_purpose are required' };

  if (!blank(src.loan_tenure_months)) {
    const t = Number(src.loan_tenure_months);
    if (!Number.isInteger(t) || t < 1 || t > 600) return { error: 'loan_tenure_months must be a whole number between 1 and 600' };
    out.loan_tenure_months = t;
  }
  for (const key of ['monthly_income_declared', 'existing_monthly_obligations']) {
    if (!blank(src[key])) {
      const r = money(src[key], key, { max: 1e8 });
      if (r.error) return r; out[key] = r.value;
    }
  }
  if (src.notes !== undefined && src.notes !== null) {
    if (typeof src.notes !== 'string' || src.notes.length > 2000) return { error: 'notes must be at most 2000 characters' };
    out.notes = src.notes;
  }
  if (src.accept_declaration !== undefined) {
    if (typeof src.accept_declaration !== 'boolean') return { error: 'accept_declaration must be true or false' };
    out.accept_declaration = src.accept_declaration;
  }
  return { value: out };
}

// Offer terms recorded by HR: amount (required, <= requested), annual rate (required), tenure (defaults to requested).
function parseTerms(body, app) {
  const amount = money(body.approved_amount, 'approved_amount', { positive: true });
  if (amount.error) return { error: 'approved_amount is required and must be a positive number' };
  if (amount.value > Number(app.loan_amount)) return { error: 'approved_amount cannot exceed the requested amount' };
  if (blank(body.interest_rate)) return { error: 'interest_rate (% per year) is required to approve' };
  const rate = money(body.interest_rate, 'interest_rate', { max: 100 });
  if (rate.error) return { error: 'interest_rate must be between 0 and 100' };
  let tenure = app.loan_tenure_months;
  if (!blank(body.approved_tenure_months)) {
    tenure = Number(body.approved_tenure_months);
    if (!Number.isInteger(tenure) || tenure < 1 || tenure > 600) return { error: 'approved_tenure_months must be a whole number between 1 and 600' };
  }
  if (!tenure) return { error: 'approved_tenure_months is required because the application has no tenure' };
  return { value: { amount: amount.value, rate: rate.value, tenure, emi: monthlyEmi(amount.value, rate.value, tenure) } };
}

const termsText = (t) => `${inr(t.amount)} at ${t.rate}% per year for ${t.tenure} months, EMI ${inr(t.emi)}`;

// Repayment figures derived from the recorded installments (nothing estimated).
async function loanSummary(db, appId) {
  const r = await db.query(
    `SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE status <> 'paid') AS remaining,
            COUNT(*) FILTER (WHERE status <> 'paid' AND due_date < CURRENT_DATE) AS overdue,
            COALESCE(SUM(principal_amount) FILTER (WHERE status <> 'paid'), 0) AS outstanding_principal,
            COALESCE(SUM(paid_amount) FILTER (WHERE status = 'paid'), 0) AS paid_total,
            COALESCE(SUM(total_amount) FILTER (WHERE status <> 'paid'), 0) AS outstanding_total,
            MIN(due_date) FILTER (WHERE status <> 'paid') AS next_due_date
       FROM repayment_installments WHERE application_id = $1 AND company_id = $2`, [appId, COMPANY_ID]);
  const s = r.rows[0];
  const n = (k) => Number(s[k]);
  return { installments: n('total'), remaining: n('remaining'), overdue: n('overdue'), outstanding_principal: n('outstanding_principal'),
    outstanding_total: n('outstanding_total'), paid_total: n('paid_total'), next_due_date: s.next_due_date };
}

const LIST_STATUSES = new Set(['draft', 'submitted', 'under_review', 'more_information_required', 'approved',
  'disbursement_pending', 'disbursed', 'completed', 'rejected', 'withdrawn', 'cancelled']);
// Whitelisted ORDER BY clauses (?sort=). "oldest" works a review queue first-in, first-out.
const LIST_SORTS = {
  newest: 'a.created_at DESC',
  oldest: 'COALESCE(a.submitted_at, a.created_at) ASC',
  updated: 'a.updated_at DESC',
  amount_desc: 'a.loan_amount DESC NULLS LAST, a.created_at DESC',
  amount_asc: 'a.loan_amount ASC NULLS LAST, a.created_at DESC',
};

// GET /api/applications/counts — number of applications per status, for tab badges.
// Same visibility as the list: an employee sees only their own, HR never sees drafts.
router.get('/counts', async (req, res) => {
  try {
    const own = req.user.role === ROLES.EMPLOYEE;
    const r = await pool.query(
      `SELECT status::text AS status, COUNT(*)::int AS n FROM applications
        WHERE company_id = $1 ${own ? 'AND customer_id = $2' : "AND status <> 'draft'"}
        GROUP BY status`, own ? [COMPANY_ID, req.user.id] : [COMPANY_ID]);
    const counts = Object.fromEntries(r.rows.map((x) => [x.status, x.n]));
    counts.all = r.rows.reduce((sum, x) => sum + x.n, 0);
    res.json(counts);
  } catch (err) {
    serverError(res, err, 'application counts');
  }
});

// GET /api/applications — HR sees submitted-and-later applications of this company,
// an employee sees only their own (including drafts).
router.get('/', async (req, res) => {
  const { page, limit, offset } = paging(req.query);
  try {
    const conditions = ['a.company_id = $1'];
    const params = [COMPANY_ID];

    if (req.user.role === ROLES.EMPLOYEE) {
      params.push(req.user.id);
      conditions.push(`a.customer_id = $${params.length}`);
    } else {
      conditions.push(`a.status <> 'draft'`);
    }
    // ?status=submitted or ?status=submitted,under_review (unknown values match nothing)
    if (typeof req.query.status === 'string' && req.query.status) {
      const wanted = req.query.status.split(',').map((x) => x.trim()).filter((x) => LIST_STATUSES.has(x));
      params.push(wanted.length ? wanted : ['__none__']);
      conditions.push(`a.status::text = ANY($${params.length}::text[])`);
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      params.push(`%${req.query.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      const p = `$${params.length}`;
      conditions.push(`(a.reference ILIKE ${p} OR a.id::text ILIKE ${p} OR c.full_name ILIKE ${p} OR c.email ILIKE ${p} OR c.employee_id ILIKE ${p})`);
    }
    const where = conditions.join(' AND ');

    const result = await pool.query(
      `SELECT a.id, a.reference, a.status, a.loan_amount, a.approved_amount, a.interest_rate, a.loan_purpose, a.emi_amount,
              a.loan_tenure_months, a.approved_tenure_months, a.created_at, a.updated_at, a.submitted_at, a.decided_at,
              a.decision_note, a.disbursed_at, a.disbursed_amount,
              c.full_name AS customer_name, c.email AS customer_email, c.monthly_salary
         FROM applications a
         LEFT JOIN customers c ON a.customer_id = c.id
        WHERE ${where}
        ORDER BY ${LIST_SORTS[req.query.sort] || LIST_SORTS.newest}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );
    const count = await pool.query(
      `SELECT COUNT(*) FROM applications a LEFT JOIN customers c ON a.customer_id = c.id WHERE ${where}`, params);

    res.json({ data: result.rows, total: parseInt(count.rows[0].count, 10), page, limit });
  } catch (err) {
    serverError(res, err, 'list applications');
  }
});

// GET /api/applications/:id
router.get('/:id', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  try {
    const result = await pool.query(
      `SELECT a.*, c.full_name AS customer_name, c.email AS customer_email,
              c.phone AS customer_phone, c.employee_id, c.department, c.designation, c.monthly_salary
         FROM applications a
         JOIN customers c ON a.customer_id = c.id
        WHERE a.id = $1 AND a.company_id = $2`,
      [req.params.id, COMPANY_ID]
    );
    const app = result.rows[0];
    // Same 404 for "missing" and "not yours" so ids cannot be probed.
    if (!app
        || (req.user.role === ROLES.EMPLOYEE && app.customer_id !== req.user.id)
        || (req.user.role === ROLES.HR && app.status === 'draft')) {
      return fail(res, 404, 'NOT_FOUND', 'Application not found');
    }

    const history = await pool.query(
      `SELECT h.from_status, h.to_status, h.note, h.created_at,
              COALESCE(u.full_name, c.full_name) AS changed_by_name, h.changed_by_role
         FROM application_status_history h
         LEFT JOIN users u ON h.changed_by = u.id
         LEFT JOIN customers c ON h.changed_by = c.id
        WHERE h.application_id = $1
        ORDER BY h.created_at ASC`,
      [app.id]
    );
    const docs = await pool.query(
      `SELECT id, original_name, document_type, mime_type, size_bytes, uploaded_at
         FROM documents WHERE application_id = $1 AND company_id = $2 ORDER BY uploaded_at`,
      [app.id, COMPANY_ID]
    );
    // Real installments only. `overdue` is computed against today's date, never stored.
    const repayments = await pool.query(
      `SELECT installment_number, due_date, principal_amount, interest_amount, total_amount, status, paid_amount, paid_at,
              payment_reference, (status <> 'paid' AND due_date < CURRENT_DATE) AS overdue
         FROM repayment_installments WHERE application_id = $1 AND company_id = $2 ORDER BY installment_number`,
      [app.id, COMPANY_ID]
    );

    const body = { ...app, history: history.rows, documents: docs.rows, repayments: repayments.rows };
    if (repayments.rows.length) body.loan_summary = await loanSummary(pool, app.id);

    // The employer's own rules, evaluated against this application (HR only; advisory except where noted).
    if (req.user.role === ROLES.HR) {
      const policy = await loadPolicy();
      const emi = app.emi_amount != null ? Number(app.emi_amount) : null;
      body.policy_check = {
        problems: policyProblems(policy, { amount: app.loan_amount, tenureMonths: app.loan_tenure_months, monthlySalary: app.monthly_salary }),
        emi_to_income_percent: emiToIncomePercent({ emi, obligations: app.existing_monthly_obligations, income: app.monthly_income_declared }),
        max_emi_income_percent: policy.max_emi_income_percent
      };
    }
    delete body.disbursed_by;
    res.json(body);
  } catch (err) {
    serverError(res, err, 'get application');
  }
});

// POST /api/applications — employee creates a draft
router.post('/', requireRole(ROLES.EMPLOYEE), async (req, res) => {
  const parsed = validateLoanFields(req.body, { requireAll: true });
  if (parsed.error) return fail(res, 400, 'VALIDATION_ERROR', parsed.error);
  const f = parsed.value;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO applications (company_id, customer_id, status, loan_amount, loan_purpose, loan_tenure_months, notes,
                                 monthly_income_declared, existing_monthly_obligations, declaration_accepted_at)
       VALUES ($1, $2, 'draft', $3, $4, $5, $6, $7, $8, CASE WHEN $9::boolean THEN NOW() END)
       RETURNING id, reference, status, loan_amount, loan_purpose, created_at`,
      [COMPANY_ID, req.user.id, f.loan_amount, f.loan_purpose, f.loan_tenure_months || null, f.notes || null,
       f.monthly_income_declared ?? null, f.existing_monthly_obligations ?? null, f.accept_declaration === true]
    );
    const app = result.rows[0];
    await client.query(
      `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role)
       VALUES ($1, $2, NULL, 'draft', $3, $4)`,
      [COMPANY_ID, app.id, req.user.id, ROLES.EMPLOYEE]
    );
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'APPLICATION_CREATED',
      resourceType: 'application', resourceId: app.id, req, client });
    await client.query('COMMIT');
    res.status(201).json(app);
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'create application');
  } finally {
    client.release();
  }
});

// PUT /api/applications/:id — employee edits their own draft / info-requested application
router.put('/:id', requireRole(ROLES.EMPLOYEE), async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found or not editable');
  const parsed = validateLoanFields(req.body, { requireAll: false });
  if (parsed.error) return fail(res, 400, 'VALIDATION_ERROR', parsed.error);
  const f = parsed.value;

  try {
    const result = await pool.query(
      `UPDATE applications SET
         loan_amount = COALESCE($1, loan_amount),
         loan_purpose = COALESCE($2, loan_purpose),
         loan_tenure_months = COALESCE($3, loan_tenure_months),
         notes = COALESCE($4, notes),
         monthly_income_declared = COALESCE($5, monthly_income_declared),
         existing_monthly_obligations = COALESCE($6, existing_monthly_obligations),
         declaration_accepted_at = CASE WHEN $7::boolean IS NULL THEN declaration_accepted_at
                                        WHEN $7::boolean THEN COALESCE(declaration_accepted_at, NOW())
                                        ELSE NULL END,
         updated_at = NOW()
       WHERE id = $8 AND company_id = $9 AND customer_id = $10 AND status = ANY($11)
       RETURNING id, reference, status, loan_amount, loan_purpose, updated_at`,
      [f.loan_amount ?? null, f.loan_purpose ?? null, f.loan_tenure_months ?? null, f.notes ?? null,
       f.monthly_income_declared ?? null, f.existing_monthly_obligations ?? null, f.accept_declaration ?? null,
       req.params.id, COMPANY_ID, req.user.id, EMPLOYEE_EDITABLE]
    );
    if (!result.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Application not found or not editable');
    res.json(result.rows[0]);
  } catch (err) {
    serverError(res, err, 'update application');
  }
});

// DELETE /api/applications/:id — employee discards their own draft (documents included)
router.delete('/:id', requireRole(ROLES.EMPLOYEE), async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  const client = await pool.connect();
  let files = [];
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `SELECT id, reference, status FROM applications WHERE id = $1 AND company_id = $2 AND customer_id = $3 FOR UPDATE`,
      [req.params.id, COMPANY_ID, req.user.id]);
    const app = r.rows[0];
    if (!app) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }
    if (app.status !== 'draft') { await client.query('ROLLBACK'); return fail(res, 409, 'INVALID_STATE', 'Only drafts can be discarded; use withdraw for a submitted application'); }
    files = (await client.query('SELECT stored_name FROM documents WHERE application_id = $1', [app.id])).rows;
    await client.query('DELETE FROM documents WHERE application_id = $1', [app.id]);
    await client.query('DELETE FROM application_status_history WHERE application_id = $1', [app.id]);
    await client.query('DELETE FROM applications WHERE id = $1', [app.id]);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'APPLICATION_DRAFT_DISCARDED',
      resourceType: 'application', resourceId: app.id, detail: { reference: app.reference }, req, client });
    await client.query('COMMIT');
    files.forEach((f) => fs.unlink(path.join(UPLOAD_DIR, path.basename(f.stored_name)), () => {}));
    res.json({ message: 'Draft discarded' });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'discard draft');
  } finally {
    client.release();
  }
});

// Everything the employee must have in place before an application can be submitted.
async function submissionProblems(client, app, customerId) {
  const problems = [];
  const need = (field, message) => problems.push({ field, message });

  const cust = (await client.query(
    `SELECT phone, address, date_of_birth, pan_number, monthly_salary, employment_verified_at FROM customers WHERE id = $1 AND company_id = $2`,
    [customerId, COMPANY_ID])).rows[0];

  if (!cust.phone) need('phone', 'Add your phone number in your profile');
  if (!cust.address) need('address', 'Add your address in your profile');
  if (!cust.date_of_birth) need('date_of_birth', 'Add your date of birth in your profile');
  if (!cust.pan_number) need('pan_number', 'Add your PAN in your profile');
  if (!app.loan_amount) need('loan_amount', 'Enter the loan amount');
  if (!app.loan_purpose) need('loan_purpose', 'Enter the purpose of the loan');
  if (!app.loan_tenure_months) need('loan_tenure_months', 'Choose a repayment tenure');
  if (app.monthly_income_declared === null) need('monthly_income_declared', 'Enter your monthly income');
  if (!app.declaration_accepted_at) need('declaration', 'Accept the declaration to continue');

  // The employer's own lending rules.
  const policy = await loadPolicy(client);
  policyProblems(policy, { amount: app.loan_amount, tenureMonths: app.loan_tenure_months, monthlySalary: cust.monthly_salary })
    .forEach((p) => need(p.field, p.message));

  const docs = await client.query(`SELECT DISTINCT document_type FROM documents WHERE application_id = $1`, [app.id]);
  const have = new Set(docs.rows.map(d => d.document_type));
  for (const [type, label] of REQUIRED_DOCUMENT_TYPES) {
    if (!have.has(type)) need(`documents.${type}`, `Upload ${label}`);
  }
  return { problems, verified: !!cust.employment_verified_at };
}

// POST /api/applications/:id/submit — employee submits (or resubmits after an info request)
router.post('/:id/submit', requireRole(ROLES.EMPLOYEE), async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // FOR UPDATE: a double-click / duplicate request waits here, then sees the new status.
    const r = await client.query(
      `SELECT * FROM applications WHERE id = $1 AND company_id = $2 AND customer_id = $3 FOR UPDATE`,
      [req.params.id, COMPANY_ID, req.user.id]
    );
    const app = r.rows[0];
    if (!app) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }
    if (!EMPLOYEE_EDITABLE.includes(app.status)) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_STATE', `An application that is ${app.status} cannot be submitted`);
    }

    const { problems, verified } = await submissionProblems(client, app, req.user.id);
    if (!verified) {
      await client.query('ROLLBACK');
      return fail(res, 403, 'EMPLOYMENT_NOT_VERIFIED', 'Your employment has not been verified by your HR team yet');
    }
    if (problems.length) {
      await client.query('ROLLBACK');
      return res.status(422).json({ error: 'Your application is incomplete', code: 'INCOMPLETE', problems });
    }

    await client.query(`UPDATE applications SET status = 'submitted', submitted_at = NOW(), updated_at = NOW() WHERE id = $1`, [app.id]);
    await addHistory(client, app, 'submitted', req.user);
    await notify(client, { customerId: req.user.id, applicationId: app.id, type: 'application_submitted',
      title: `Application ${app.reference} submitted`, body: 'Your employer will review it. You will be notified of any update.' });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'APPLICATION_SUBMITTED',
      resourceType: 'application', resourceId: app.id, detail: { from: app.status, reference: app.reference }, req, client });
    await client.query('COMMIT');
    res.json({ message: 'Application submitted', id: app.id, reference: app.reference, status: 'submitted' });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'submit application');
  } finally {
    client.release();
  }
});

// Runs one employee-driven status change under a row lock.
async function employeeTransition(req, res, { to, note, extraSql = '', extraParams = [], notifyMsg, auditAction, requires }) {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `SELECT * FROM applications WHERE id = $1 AND company_id = $2 AND customer_id = $3 FOR UPDATE`,
      [req.params.id, COMPANY_ID, req.user.id]);
    const app = r.rows[0];
    if (!app) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }
    if (!(TRANSITIONS[app.status] || []).includes(to) || (to === 'withdrawn' && !EMPLOYEE_WITHDRAWABLE.includes(app.status))) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_TRANSITION', `An application that is ${app.status.replace(/_/g, ' ')} cannot be ${to === 'withdrawn' ? 'withdrawn' : 'moved to ' + to.replace(/_/g, ' ')}`);
    }
    if (requires) {
      const problem = requires(app);
      if (problem) { await client.query('ROLLBACK'); return fail(res, 409, problem.code, problem.message); }
    }
    await client.query(
      `UPDATE applications SET status = $1, updated_at = NOW()${extraSql} WHERE id = $2`, [to, app.id, ...extraParams]);
    await addHistory(client, app, to, req.user, note);
    await notify(client, { customerId: req.user.id, applicationId: app.id, ...notifyMsg(app) });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: auditAction, resourceType: 'application',
      resourceId: app.id, detail: { from: app.status, to, reason: note || undefined }, req, client });
    await client.query('COMMIT');
    res.json({ id: app.id, reference: app.reference, status: to });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, auditAction);
  } finally {
    client.release();
  }
}

// POST /api/applications/:id/accept-offer — the employee accepts the approved terms
router.post('/:id/accept-offer', requireRole(ROLES.EMPLOYEE), (req, res) =>
  employeeTransition(req, res, {
    to: 'disbursement_pending', note: 'Offer accepted by the employee', auditAction: 'OFFER_ACCEPTED',
    extraSql: ', offer_accepted_at = NOW()',
    requires: (a) => (a.approved_amount == null || a.interest_rate == null || !a.approved_tenure_months || a.emi_amount == null)
      ? { code: 'TERMS_MISSING', message: 'Your employer has not recorded the final terms yet' } : null,
    notifyMsg: (a) => ({ type: 'offer_accepted', title: `You accepted the offer on ${a.reference}`,
      body: 'Your employer will confirm the disbursement. You will be notified when it is recorded.' })
  }));

// POST /api/applications/:id/withdraw — the employee withdraws before disbursement (also declines an offer)
router.post('/:id/withdraw', requireRole(ROLES.EMPLOYEE), (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length > 500) return fail(res, 400, 'VALIDATION_ERROR', 'reason must be at most 500 characters');
  return employeeTransition(req, res, {
    to: 'withdrawn', note: reason || 'Withdrawn by the employee', auditAction: 'APPLICATION_WITHDRAWN',
    extraSql: ', closed_at = NOW()',
    notifyMsg: (a) => ({ type: 'application_withdrawn', title: `You withdrew application ${a.reference}`, body: reason || null })
  });
});

// POST /api/applications/:id/decision — Corporate HR: review / approve / reject / request info / revise terms / cancel offer
router.post('/:id/decision', requireRole(ROLES.HR), async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  const { action } = req.body || {};
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

  const rule = typeof action === 'string' && Object.hasOwn(HR_ACTIONS, action) ? HR_ACTIONS[action] : null;
  if (!rule) return fail(res, 400, 'VALIDATION_ERROR', `Invalid action. Use: ${Object.keys(HR_ACTIONS).join(', ')}`);
  if (rule.reasonRequired && note.length < MIN_REASON) {
    return fail(res, 400, 'REASON_REQUIRED', `A reason of at least ${MIN_REASON} characters is required for "${action}"`);
  }
  if (note.length > 2000) return fail(res, 400, 'VALIDATION_ERROR', 'note must be at most 2000 characters');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Row lock serialises concurrent decisions: the second request re-reads the new status
    // and fails the transition check below instead of overwriting the first decision.
    const r = await client.query(
      `SELECT * FROM applications WHERE id = $1 AND company_id = $2 FOR UPDATE`, [req.params.id, COMPANY_ID]);
    const app = r.rows[0];
    if (!app || app.status === 'draft') { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }

    const allowed = rule.sameStatus ? app.status === rule.sameStatus : (TRANSITIONS[app.status] || []).includes(rule.to);
    if (!allowed) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_TRANSITION', `Cannot ${action.replace(/_/g, ' ')} an application that is ${app.status.replace(/_/g, ' ')}`);
    }

    let terms = null;
    if (rule.terms) {
      const t = parseTerms(req.body, app);
      if (t.error) { await client.query('ROLLBACK'); return fail(res, 400, 'VALIDATION_ERROR', t.error); }
      terms = t.value;
    }

    await client.query(
      `UPDATE applications SET
         status = $1,
         decided_by = CASE WHEN $2::boolean THEN $3::uuid ELSE decided_by END,
         decided_at = CASE WHEN $2::boolean THEN NOW() ELSE decided_at END,
         decision_note = CASE WHEN $2::boolean THEN $4::text ELSE decision_note END,
         approved_amount = COALESCE($6::numeric, approved_amount),
         interest_rate = COALESCE($7::numeric, interest_rate),
         approved_tenure_months = COALESCE($8::int, approved_tenure_months),
         emi_amount = COALESCE($9::numeric, emi_amount),
         closed_at = CASE WHEN $10::boolean THEN NOW() ELSE closed_at END,
         updated_at = NOW()
       WHERE id = $5`,
      [rule.to, !!rule.decision, req.user.id, note || null, app.id, terms?.amount ?? null, terms?.rate ?? null,
       terms?.tenure ?? null, terms?.emi ?? null, !!rule.closes]);

    const historyNote = [action === 'revise_terms' ? 'Offer terms revised' : null, terms ? termsText(terms) : null, note || null].filter(Boolean).join(' - ');
    await addHistory(client, app, rule.to, req.user, historyNote || null);

    const msg = EMPLOYEE_MESSAGES[rule.to];
    const body = [terms ? `Approved: ${termsText(terms)}.` : null, note || null].filter(Boolean).join(' ');
    await notify(client, { customerId: app.customer_id, applicationId: app.id, type: action === 'revise_terms' ? 'offer_revised' : msg.type,
      title: `${action === 'revise_terms' ? 'The terms of your offer were updated' : msg.title} (${app.reference})`, body: body || null });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role,
      action: action === 'revise_terms' ? 'OFFER_TERMS_REVISED' : `APPLICATION_${rule.to.toUpperCase()}`,
      resourceType: 'application', resourceId: app.id,
      detail: { from: app.status, to: rule.to, reason: note || undefined,
        terms: terms ? { approved_amount: terms.amount, interest_rate: terms.rate, tenure_months: terms.tenure } : undefined }, req, client });

    await client.query('COMMIT');
    res.json({ message: action === 'revise_terms' ? 'Offer terms updated' : `Application ${rule.to.replace(/_/g, ' ')}`,
      id: app.id, status: rule.to, ...(terms ? { emi_amount: terms.emi } : {}) });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'application decision');
  } finally {
    client.release();
  }
});

// POST /api/applications/:id/disburse — HR confirms the funds were sent and records the payment reference.
// This does not move money: it records that an authorised person confirms it happened, and from the
// confirmed principal it generates the repayment schedule.
router.post('/:id/disburse', requireRole(ROLES.HR), async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  const b = req.body || {};
  const method = b.method;
  const reference = typeof b.reference === 'string' ? b.reference.trim() : '';
  if (!DISBURSEMENT_METHODS.includes(method)) return fail(res, 400, 'VALIDATION_ERROR', `method must be one of: ${DISBURSEMENT_METHODS.join(', ')}`);
  if (!/^[A-Za-z0-9][A-Za-z0-9._/ #:-]{2,99}$/.test(reference)) return fail(res, 400, 'VALIDATION_ERROR', 'reference (bank / payroll transaction id) is required: 3-100 letters, numbers or . _ / - # :');
  if (!blank(b.disbursed_on) && !isDate(b.disbursed_on)) return fail(res, 400, 'VALIDATION_ERROR', 'disbursed_on must be a date as YYYY-MM-DD');
  if (!blank(b.first_due_date) && !isDate(b.first_due_date)) return fail(res, 400, 'VALIDATION_ERROR', 'first_due_date must be a date as YYYY-MM-DD');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(`SELECT * FROM applications WHERE id = $1 AND company_id = $2 FOR UPDATE`, [req.params.id, COMPANY_ID]);
    const app = r.rows[0];
    if (!app || app.status === 'draft') { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }
    if (app.status !== 'disbursement_pending') {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_TRANSITION', app.status === 'approved'
        ? 'The employee has not accepted the offer yet'
        : `Cannot record a disbursement for an application that is ${app.status.replace(/_/g, ' ')}`);
    }

    let amount = Number(app.approved_amount);
    if (!blank(b.amount)) {
      const a = money(b.amount, 'amount', { positive: true });
      if (a.error || a.value > Number(app.approved_amount)) { await client.query('ROLLBACK'); return fail(res, 400, 'VALIDATION_ERROR', 'amount must be positive and cannot exceed the approved amount'); }
      amount = a.value;
    }

    const dates = (await client.query(
      `SELECT COALESCE($1::date, CURRENT_DATE) AS disbursed_on, ($2::timestamptz)::date AS accepted_on, CURRENT_DATE AS today`,
      [blank(b.disbursed_on) ? null : b.disbursed_on, app.offer_accepted_at])).rows[0];
    const disbursedOn = dates.disbursed_on instanceof Date ? dates.disbursed_on.toISOString().slice(0, 10) : String(dates.disbursed_on);
    const check = (await client.query('SELECT $1::date > CURRENT_DATE AS future, $1::date < $2::date AS before_accept', [disbursedOn, dates.accepted_on])).rows[0];
    if (check.future) { await client.query('ROLLBACK'); return fail(res, 400, 'VALIDATION_ERROR', 'disbursed_on cannot be in the future'); }
    if (check.before_accept) { await client.query('ROLLBACK'); return fail(res, 400, 'VALIDATION_ERROR', 'disbursed_on cannot be before the employee accepted the offer'); }

    const firstDue = blank(b.first_due_date) ? addMonths(disbursedOn, 1) : b.first_due_date;
    const limit = (await client.query(`SELECT $1::date <= $2::date AS not_after, $1::date > ($2::date + 366) AS too_far`, [firstDue, disbursedOn])).rows[0];
    if (limit.not_after) { await client.query('ROLLBACK'); return fail(res, 400, 'VALIDATION_ERROR', 'first_due_date must be after the disbursement date'); }
    if (limit.too_far) { await client.query('ROLLBACK'); return fail(res, 400, 'VALIDATION_ERROR', 'first_due_date must be within a year of the disbursement'); }

    const tenure = app.approved_tenure_months;
    const rows = buildSchedule({ principal: amount, annualRatePercent: Number(app.interest_rate), months: tenure, firstDueDate: firstDue });
    const emi = monthlyEmi(amount, Number(app.interest_rate), tenure);

    await client.query(
      `INSERT INTO repayment_installments (company_id, application_id, installment_number, due_date, principal_amount, interest_amount, total_amount)
       SELECT $1, $2, n, d, p, i, t FROM unnest($3::int[], $4::date[], $5::numeric[], $6::numeric[], $7::numeric[]) AS s(n, d, p, i, t)`,
      [COMPANY_ID, app.id, rows.map(x => x.installment_number), rows.map(x => x.due_date), rows.map(x => x.principal_amount),
       rows.map(x => x.interest_amount), rows.map(x => x.total_amount)]);
    await client.query(
      `UPDATE applications SET status = 'disbursed', disbursed_at = $2::date, disbursed_amount = $3, disbursement_method = $4,
              disbursement_reference = $5, disbursed_by = $6, first_due_date = $7::date, emi_amount = $8, updated_at = NOW()
        WHERE id = $1`, [app.id, disbursedOn, amount, method, reference, req.user.id, firstDue, emi]);
    await addHistory(client, app, 'disbursed', req.user, `Disbursement of ${inr(amount)} confirmed (${method.replace('_', ' ')}, ref ${reference}). First installment due ${firstDue}.`);
    await notify(client, { customerId: app.customer_id, applicationId: app.id, type: 'loan_disbursed',
      title: `Your loan ${app.reference} was disbursed`,
      body: `${inr(amount)} sent on ${disbursedOn} (ref ${reference}). Repayment: ${tenure} installments of about ${inr(emi)}, the first due ${firstDue}.` });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'LOAN_DISBURSED', resourceType: 'application', resourceId: app.id,
      detail: { amount, method, reference, disbursed_on: disbursedOn, first_due_date: firstDue, installments: tenure }, req, client });
    await client.query('COMMIT');
    res.status(201).json({ id: app.id, status: 'disbursed', disbursed_amount: amount, emi_amount: emi, first_due_date: firstDue, installments: rows.length });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505' && /disbursement_reference/.test(err.constraint || '')) {
      return fail(res, 409, 'DUPLICATE_REFERENCE', 'This payment reference is already recorded against another loan');
    }
    serverError(res, err, 'disburse');
  } finally {
    client.release();
  }
});

// Locks the application and the installment, then runs `apply`. Shared by pay / miss.
async function installmentAction(req, res, { auditAction, apply }) {
  const n = Number(req.params.n);
  if (!isUuid(req.params.id) || !Number.isInteger(n) || n < 1) return fail(res, 404, 'NOT_FOUND', 'Installment not found');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(`SELECT * FROM applications WHERE id = $1 AND company_id = $2 FOR UPDATE`, [req.params.id, COMPANY_ID]);
    const app = r.rows[0];
    if (!app || app.status === 'draft') { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }
    if (app.status !== 'disbursed') { await client.query('ROLLBACK'); return fail(res, 409, 'INVALID_STATE', 'Installments can only be recorded on a disbursed loan'); }
    const i = (await client.query(
      `SELECT *, (due_date < CURRENT_DATE) AS past_due FROM repayment_installments
        WHERE application_id = $1 AND company_id = $2 AND installment_number = $3 FOR UPDATE`, [app.id, COMPANY_ID, n])).rows[0];
    if (!i) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Installment not found'); }
    const out = await apply({ client, app, inst: i, req });
    if (out?.error) { await client.query('ROLLBACK'); return fail(res, out.status || 409, out.code, out.error); }
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: auditAction, resourceType: 'application', resourceId: app.id,
      detail: { installment: n, ...(out.audit || {}) }, req, client });
    await client.query('COMMIT');
    res.json(out.body);
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, auditAction);
  } finally {
    client.release();
  }
}

// POST /api/applications/:id/installments/:n/pay — HR records that an installment was received
router.post('/:id/installments/:n/pay', requireRole(ROLES.HR), (req, res) => installmentAction(req, res, {
  auditAction: 'INSTALLMENT_PAID',
  apply: async ({ client, app, inst, req }) => {
    const b = req.body || {};
    if (inst.status === 'paid') return { error: 'This installment is already recorded as paid', code: 'ALREADY_PAID' };
    if (!blank(b.paid_on) && !isDate(b.paid_on)) return { error: 'paid_on must be a date as YYYY-MM-DD', code: 'VALIDATION_ERROR', status: 400 };
    const reference = typeof b.reference === 'string' ? b.reference.trim() : '';
    if (reference.length > 100) return { error: 'reference must be at most 100 characters', code: 'VALIDATION_ERROR', status: 400 };
    if (!blank(b.amount) && Math.round(Number(b.amount) * 100) !== Math.round(Number(inst.total_amount) * 100)) {
      return { error: `Partial payments are not supported. This installment is ${inr(inst.total_amount)}`, code: 'AMOUNT_MISMATCH', status: 400 };
    }
    // installments are settled in order
    const earlier = await client.query(
      `SELECT 1 FROM repayment_installments WHERE application_id = $1 AND installment_number < $2 AND status <> 'paid' LIMIT 1`, [app.id, inst.installment_number]);
    if (earlier.rows[0]) return { error: 'Earlier installments must be recorded first', code: 'OUT_OF_ORDER' };
    const dt = (await client.query(
      `SELECT COALESCE($1::date, CURRENT_DATE) AS paid_on, COALESCE($1::date, CURRENT_DATE) > CURRENT_DATE AS future,
              COALESCE($1::date, CURRENT_DATE) < $2::date AS before_disbursal`, [blank(b.paid_on) ? null : b.paid_on, app.disbursed_at])).rows[0];
    if (dt.future) return { error: 'paid_on cannot be in the future', code: 'VALIDATION_ERROR', status: 400 };
    if (dt.before_disbursal) return { error: 'paid_on cannot be before the disbursement date', code: 'VALIDATION_ERROR', status: 400 };

    await client.query(
      `UPDATE repayment_installments SET status = 'paid', paid_amount = total_amount, paid_at = COALESCE($3::date, CURRENT_DATE),
              payment_reference = $4, recorded_by = $5 WHERE id = $1 AND company_id = $2`,
      [inst.id, COMPANY_ID, blank(b.paid_on) ? null : b.paid_on, reference || null, req.user.id]);
    const left = (await client.query(
      `SELECT COUNT(*) FROM repayment_installments WHERE application_id = $1 AND status <> 'paid'`, [app.id])).rows[0].count;
    const total = (await client.query(`SELECT COUNT(*) FROM repayment_installments WHERE application_id = $1`, [app.id])).rows[0].count;
    let status = 'disbursed';
    if (parseInt(left, 10) === 0) {
      status = 'completed';
      await client.query(`UPDATE applications SET status = 'completed', closed_at = NOW(), updated_at = NOW() WHERE id = $1`, [app.id]);
      await addHistory(client, app, 'completed', req.user, 'All installments paid');
      await notify(client, { customerId: app.customer_id, applicationId: app.id, type: 'loan_completed',
        title: `Your loan ${app.reference} is fully repaid`, body: 'All installments have been recorded as paid. No further payments are due.' });
    } else {
      await notify(client, { customerId: app.customer_id, applicationId: app.id, type: 'installment_paid',
        title: `Installment ${inst.installment_number} of ${total} received (${app.reference})`,
        body: `${inr(inst.total_amount)} recorded as paid. ${left} installment${left === '1' ? '' : 's'} remaining.` });
    }
    return { audit: { amount: Number(inst.total_amount), reference: reference || undefined, completed: status === 'completed' },
      body: { id: app.id, installment: inst.installment_number, status: 'paid', loan_status: status, remaining: parseInt(left, 10) } };
  }
}));

// POST /api/applications/:id/installments/:n/miss — HR marks an overdue, unpaid installment as missed
router.post('/:id/installments/:n/miss', requireRole(ROLES.HR), (req, res) => installmentAction(req, res, {
  auditAction: 'INSTALLMENT_MISSED',
  apply: async ({ client, app, inst }) => {
    if (inst.status !== 'scheduled') return { error: `Only a scheduled installment can be marked missed (this one is ${inst.status})`, code: 'INVALID_STATE' };
    if (!inst.past_due) return { error: 'The installment is not past its due date yet', code: 'NOT_OVERDUE' };
    await client.query(`UPDATE repayment_installments SET status = 'missed', recorded_by = $3 WHERE id = $1 AND company_id = $2`, [inst.id, COMPANY_ID, req.user.id]);
    await notify(client, { customerId: app.customer_id, applicationId: app.id, type: 'installment_missed',
      title: `Installment ${inst.installment_number} of ${app.reference} is overdue`,
      body: `${inr(inst.total_amount)} was due on ${inst.due_date}. Please contact your HR team.` });
    return { body: { id: app.id, installment: inst.installment_number, status: 'missed' } };
  }
}));

module.exports = router;
