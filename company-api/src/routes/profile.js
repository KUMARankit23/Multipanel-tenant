const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireEmployee, ROLES, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError } = require('../helpers/http');

// The signed-in person's own profile and "what should I do next" overview. The identity always
// comes from the verified token (req.user), never from a client-supplied id.
const router = express.Router();
router.use(requireAuth);

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const company = () => ({ id: COMPANY_ID, name: process.env.COMPANY_NAME || null });

const PROFILE_SQL = `SELECT id, email, full_name, phone, address, date_of_birth, pan_number,
       employee_id, department, designation, monthly_salary, date_of_joining,
       employment_verified_at, status, created_at
  FROM customers WHERE id = $1 AND company_id = $2`;

// Employee-editable fields. Employment details (employee id, department, salary...) are managed by HR.
function parseProfile(body) {
  const value = {}; const errors = [];
  const src = body || {};
  const set = (key, v) => { value[key] = v; };

  if (src.phone !== undefined) {
    if (src.phone === '' || src.phone === null) set('phone', null);
    else if (typeof src.phone !== 'string' || !/^\+?[0-9][0-9 ()-]{5,19}$/.test(src.phone.trim())) errors.push('phone is not a valid number');
    else set('phone', src.phone.trim());
  }
  if (src.address !== undefined) {
    if (src.address === '' || src.address === null) set('address', null);
    else if (typeof src.address !== 'string' || src.address.trim().length < 5 || src.address.length > 500) errors.push('address must be 5-500 characters');
    else set('address', src.address.trim());
  }
  if (src.date_of_birth !== undefined) {
    if (src.date_of_birth === '' || src.date_of_birth === null) set('date_of_birth', null);
    else {
      const s = typeof src.date_of_birth === 'string' ? src.date_of_birth.trim() : '';
      const d = new Date(`${s}T00:00:00Z`);
      const age = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
      if (!DATE_RE.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) errors.push('date_of_birth must be a valid date as YYYY-MM-DD');
      else if (age < 18 || age > 100) errors.push('date_of_birth must make you between 18 and 100 years old');
      else set('date_of_birth', s);
    }
  }
  if (src.pan_number !== undefined) {
    if (src.pan_number === '' || src.pan_number === null) set('pan_number', null);
    else {
      const pan = typeof src.pan_number === 'string' ? src.pan_number.trim().toUpperCase() : '';
      if (!PAN_RE.test(pan)) errors.push('pan_number must look like ABCDE1234F');
      else set('pan_number', pan);
    }
  }
  return { value, errors };
}

// GET /api/profile
router.get('/', async (req, res) => {
  try {
    if (req.user.role === ROLES.HR) {
      return res.json({ role: ROLES.HR, id: req.user.id, email: req.user.email, full_name: req.user.name, company: company() });
    }
    const r = await pool.query(PROFILE_SQL, [req.user.id, COMPANY_ID]);
    res.json({ role: ROLES.EMPLOYEE, ...r.rows[0], employment_verified: !!r.rows[0]?.employment_verified_at, company: company() });
  } catch (err) {
    serverError(res, err, 'get profile');
  }
});

// PATCH /api/profile — employee updates the fields they are allowed to change
router.patch('/', requireEmployee, async (req, res) => {
  const { value, errors } = parseProfile(req.body);
  if (errors.length) return fail(res, 400, 'VALIDATION_ERROR', errors.join('; '));
  const keys = Object.keys(value);
  if (!keys.length) return fail(res, 400, 'VALIDATION_ERROR', 'Provide at least one of: phone, address, date_of_birth, pan_number');

  // Column names come from parseProfile's fixed key set.
  const sets = keys.map((k, i) => `${k} = $${i + 1}`);
  try {
    await pool.query(
      `UPDATE customers SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${keys.length + 1} AND company_id = $${keys.length + 2}`,
      [...keys.map(k => value[k]), req.user.id, COMPANY_ID]);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'PROFILE_UPDATED',
      resourceType: 'employee', resourceId: req.user.id, detail: { fields: keys }, req });
    const r = await pool.query(PROFILE_SQL, [req.user.id, COMPANY_ID]);
    res.json({ role: ROLES.EMPLOYEE, ...r.rows[0], employment_verified: !!r.rows[0].employment_verified_at, company: company() });
  } catch (err) {
    serverError(res, err, 'update profile');
  }
});

// GET /api/profile/overview — employee dashboard data built only from real records:
// verification state, missing profile fields, application counts and the actions that follow from them.
router.get('/overview', requireEmployee, async (req, res) => {
  try {
    const prof = (await pool.query(PROFILE_SQL, [req.user.id, COMPANY_ID])).rows[0];
    const apps = (await pool.query(
      `SELECT id, reference, status, loan_amount, approved_amount, interest_rate, loan_tenure_months, approved_tenure_months, emi_amount,
              disbursed_amount, loan_purpose, decided_at, disbursed_at, first_due_date, updated_at, created_at
         FROM applications WHERE customer_id = $1 AND company_id = $2 ORDER BY created_at DESC`,
      [req.user.id, COMPANY_ID])).rows;
    const unread = (await pool.query(
      `SELECT COUNT(*) FROM notifications WHERE customer_id = $1 AND company_id = $2 AND read_at IS NULL`,
      [req.user.id, COMPANY_ID])).rows[0].count;
    const nextRepayment = (await pool.query(
      `SELECT r.installment_number, r.due_date, r.total_amount, a.reference
         FROM repayment_installments r JOIN applications a ON a.id = r.application_id
        WHERE a.customer_id = $1 AND r.company_id = $2 AND a.status = 'disbursed' AND r.status <> 'paid'
        ORDER BY r.due_date LIMIT 1`, [req.user.id, COMPANY_ID])).rows[0] || null;
    const LOAN_STATUSES = ['approved', 'disbursement_pending', 'disbursed', 'completed'];
    const loanIds = apps.filter((a) => LOAN_STATUSES.includes(a.status)).map((a) => a.id);
    const books = loanIds.length ? (await pool.query(
      `SELECT application_id, COUNT(*) FILTER (WHERE status <> 'paid') AS remaining,
              COUNT(*) FILTER (WHERE status <> 'paid' AND due_date < CURRENT_DATE) AS overdue,
              COALESCE(SUM(principal_amount) FILTER (WHERE status <> 'paid'), 0) AS outstanding_principal,
              MIN(due_date) FILTER (WHERE status <> 'paid') AS next_due_date
         FROM repayment_installments WHERE company_id = $1 AND application_id = ANY($2) GROUP BY application_id`, [COMPANY_ID, loanIds])).rows : [];
    const bookOf = (id) => books.find((b) => b.application_id === id);

    const missing = ['phone', 'address', 'date_of_birth', 'pan_number'].filter(k => !prof[k]);
    const verified = !!prof.employment_verified_at;
    const byStatus = {};
    for (const a of apps) byStatus[a.status] = (byStatus[a.status] || 0) + 1;

    const actions = [];
    if (!verified) actions.push({ type: 'verification', text: 'Your employment is awaiting verification by your HR team. You can prepare a draft meanwhile.', link: null });
    if (missing.length) actions.push({ type: 'profile', text: `Complete your profile (${missing.join(', ').replace(/_/g, ' ')})`, link: '/profile' });
    for (const a of apps.filter(x => x.status === 'more_information_required')) {
      actions.push({ type: 'more_info', text: `Your employer needs more information on ${a.reference}`, link: `/applications/${a.id}` });
    }
    for (const a of apps.filter(x => x.status === 'approved')) {
      actions.push({ type: 'offer', text: `Review and accept your loan offer ${a.reference}`, link: `/applications/${a.id}` });
    }
    for (const a of apps.filter(x => x.status === 'disbursement_pending')) {
      actions.push({ type: 'info', text: `${a.reference}: waiting for your employer to confirm the disbursement`, link: `/applications/${a.id}` });
    }
    for (const a of apps.filter(x => x.status === 'disbursed' && Number(bookOf(x.id)?.overdue) > 0)) {
      actions.push({ type: 'overdue', text: `${a.reference} has ${bookOf(a.id).overdue} overdue installment(s). Please contact your HR team.`, link: `/applications/${a.id}` });
    }
    for (const a of apps.filter(x => x.status === 'draft')) {
      actions.push({ type: 'draft', text: `Finish and submit your draft ${a.reference}`, link: `/applications/${a.id}/edit` });
    }

    res.json({
      employee: { full_name: prof.full_name, email: prof.email },
      company: company(),
      employment: { verified, verified_at: prof.employment_verified_at, employee_id: prof.employee_id,
        department: prof.department, designation: prof.designation, date_of_joining: prof.date_of_joining },
      profile_missing: missing,
      applications: { total: apps.length, by_status: byStatus, recent: apps.slice(0, 5) },
      approved_loans: apps.filter(a => LOAN_STATUSES.includes(a.status)).map(a => {
        const b = bookOf(a.id);
        return {
          id: a.id, reference: a.reference, status: a.status, requested_amount: a.loan_amount, approved_amount: a.approved_amount,
          interest_rate: a.interest_rate, tenure_months: a.approved_tenure_months || a.loan_tenure_months, emi_amount: a.emi_amount,
          decided_at: a.decided_at, disbursed_at: a.disbursed_at, disbursed_amount: a.disbursed_amount,
          outstanding_principal: b ? Number(b.outstanding_principal) : null, remaining_installments: b ? Number(b.remaining) : null,
          overdue_installments: b ? Number(b.overdue) : null, next_due_date: b ? b.next_due_date : null };
      }),
      next_repayment: nextRepayment,
      unread_notifications: parseInt(unread, 10),
      actions
    });
  } catch (err) {
    serverError(res, err, 'profile overview');
  }
});

module.exports = router;
