const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, ROLES, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, paging, isUuid } = require('../helpers/http');
const { notify } = require('../helpers/notify');

const router = express.Router();
router.use(requireAuth);

// Allowed status transitions — enforced server-side for every status change.
const TRANSITIONS = {
  draft:                     ['submitted'],
  submitted:                 ['under_review', 'more_information_required'],
  under_review:              ['approved', 'rejected', 'more_information_required'],
  more_information_required: ['submitted'],
  approved:                  [],
  rejected:                  []
};

// Employee-editable states: the employee may change the request while it is a draft or
// after HR has asked for more information.
const EMPLOYEE_EDITABLE = ['draft', 'more_information_required'];

// HR decisions. Each is a dedicated business action; there is no generic "set status".
const HR_ACTIONS = {
  review:    { to: 'under_review' },
  approve:   { to: 'approved',                  decision: true },
  reject:    { to: 'rejected',                  decision: true, reasonRequired: true },
  more_info: { to: 'more_information_required', reasonRequired: true }
};
const MIN_REASON = 5;

// What the employee is told when HR moves the application.
const EMPLOYEE_MESSAGES = {
  under_review:              { type: 'application_under_review', title: 'Your application is under review' },
  approved:                  { type: 'application_approved',     title: 'Your application was approved' },
  rejected:                  { type: 'application_rejected',     title: 'Your application was not approved' },
  more_information_required: { type: 'application_more_info',    title: 'More information is needed on your application' }
};

// Documents every application must carry before it can be submitted.
const REQUIRED_DOCUMENT_TYPES = [
  ['salary_slip', 'a salary slip'],
  ['identity_proof', 'an identity proof']
];
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

const money = (v, label, { min = 0, max = 1e9, positive = false } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (positive && n <= 0)) return { error: `${label} must be ${positive ? 'a positive' : 'a non-negative'} number` };
  return { value: n };
};
const blank = (v) => v === undefined || v === null || v === '';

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
    if (typeof req.query.status === 'string' && req.query.status) {
      params.push(req.query.status);
      conditions.push(`a.status = $${params.length}`);
    }
    // Search by application reference or the applicant's name / email / employee id.
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      params.push(`%${req.query.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      const p = `$${params.length}`;
      conditions.push(`(a.reference ILIKE ${p} OR a.id::text ILIKE ${p} OR c.full_name ILIKE ${p} OR c.email ILIKE ${p} OR c.employee_id ILIKE ${p})`);
    }
    const where = conditions.join(' AND ');

    const result = await pool.query(
      `SELECT a.id, a.reference, a.status, a.loan_amount, a.approved_amount, a.loan_purpose, a.emi_amount,
              a.loan_tenure_months, a.created_at, a.updated_at, a.submitted_at, a.decided_at, a.decision_note,
              c.full_name AS customer_name, c.email AS customer_email, c.monthly_salary
         FROM applications a
         LEFT JOIN customers c ON a.customer_id = c.id
        WHERE ${where}
        ORDER BY a.created_at DESC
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
    // Real installments only. Empty until a disbursement integration writes them.
    const repayments = await pool.query(
      `SELECT installment_number, due_date, principal_amount, interest_amount, total_amount, status, paid_amount, paid_at
         FROM repayment_installments WHERE application_id = $1 AND company_id = $2 ORDER BY installment_number`,
      [app.id, COMPANY_ID]
    );

    res.json({ ...app, history: history.rows, documents: docs.rows, repayments: repayments.rows });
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

// Everything the employee must have in place before an application can be submitted.
async function submissionProblems(client, app, customerId) {
  const problems = [];
  const need = (field, message) => problems.push({ field, message });

  const cust = (await client.query(
    `SELECT phone, address, date_of_birth, pan_number, employment_verified_at FROM customers WHERE id = $1 AND company_id = $2`,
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
    await client.query(
      `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role)
       VALUES ($1, $2, $3, 'submitted', $4, $5)`,
      [COMPANY_ID, app.id, app.status, req.user.id, ROLES.EMPLOYEE]
    );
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

// POST /api/applications/:id/decision — Corporate HR review / approve / reject / request info
router.post('/:id/decision', requireRole(ROLES.HR), async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  const { action } = req.body || {};
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

  const rule = typeof action === 'string' && Object.hasOwn(HR_ACTIONS, action) ? HR_ACTIONS[action] : null;
  if (!rule) return fail(res, 400, 'VALIDATION_ERROR', 'Invalid action. Use: review, approve, reject, more_info');
  if (rule.reasonRequired && note.length < MIN_REASON) {
    return fail(res, 400, 'REASON_REQUIRED', `A reason of at least ${MIN_REASON} characters is required to ${action === 'reject' ? 'reject' : 'request more information on'} an application`);
  }
  if (note.length > 2000) return fail(res, 400, 'VALIDATION_ERROR', 'note must be at most 2000 characters');

  // Terms HR may record when approving. Both optional; nothing is defaulted or invented.
  let approvedAmount = null;
  let interestRate = null;
  if (action === 'approve') {
    if (!blank(req.body.approved_amount)) {
      const r = money(req.body.approved_amount, 'approved_amount', { positive: true });
      if (r.error) return fail(res, 400, 'VALIDATION_ERROR', r.error);
      approvedAmount = r.value;
    }
    if (!blank(req.body.interest_rate)) {
      const r = money(req.body.interest_rate, 'interest_rate', { max: 100 });
      if (r.error) return fail(res, 400, 'VALIDATION_ERROR', r.error);
      interestRate = r.value;
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Row lock serialises concurrent decisions: the second request re-reads the new status
    // and fails the transition check below instead of overwriting the first decision.
    const r = await client.query(
      `SELECT id, reference, status, customer_id, loan_amount FROM applications WHERE id = $1 AND company_id = $2 FOR UPDATE`,
      [req.params.id, COMPANY_ID]
    );
    const app = r.rows[0];
    if (!app || app.status === 'draft') { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }

    if (!(TRANSITIONS[app.status] || []).includes(rule.to)) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_TRANSITION', `Cannot move from ${app.status} to ${rule.to}`);
    }
    if (approvedAmount !== null && approvedAmount > Number(app.loan_amount)) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'VALIDATION_ERROR', 'approved_amount cannot exceed the requested amount');
    }

    await client.query(
      `UPDATE applications SET
         status = $1,
         decided_by = CASE WHEN $2::boolean THEN $3::uuid ELSE decided_by END,
         decided_at = CASE WHEN $2::boolean THEN NOW() ELSE decided_at END,
         decision_note = CASE WHEN $2::boolean THEN $4::text ELSE decision_note END,
         approved_amount = CASE WHEN $6::numeric IS NOT NULL THEN $6::numeric ELSE approved_amount END,
         interest_rate = CASE WHEN $7::numeric IS NOT NULL THEN $7::numeric ELSE interest_rate END,
         updated_at = NOW()
       WHERE id = $5`,
      [rule.to, !!rule.decision, req.user.id, note || null, app.id, approvedAmount, interestRate]
    );
    await client.query(
      `INSERT INTO application_status_history
         (company_id, application_id, from_status, to_status, changed_by, changed_by_role, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [COMPANY_ID, app.id, app.status, rule.to, req.user.id, ROLES.HR, note || null]
    );
    const msg = EMPLOYEE_MESSAGES[rule.to];
    await notify(client, { customerId: app.customer_id, applicationId: app.id, type: msg.type,
      title: `${msg.title} (${app.reference})`, body: note || null });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role,
      action: `APPLICATION_${rule.to.toUpperCase()}`, resourceType: 'application', resourceId: app.id,
      detail: { from: app.status, to: rule.to, reason: note || undefined, approved_amount: approvedAmount ?? undefined }, req, client });

    await client.query('COMMIT');
    res.json({ message: `Application ${rule.to.replace(/_/g, ' ')}`, id: app.id, status: rule.to });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'application decision');
  } finally {
    client.release();
  }
});

module.exports = router;
