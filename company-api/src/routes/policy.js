const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireHR, requireEmployee, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError } = require('../helpers/http');
const { maxEligibleAmount } = require('../helpers/loan');

// The company's own lending rules. HR sets them; employees can read them and see what they may borrow.
const router = express.Router();
router.use(requireAuth);

const FIELDS = ['min_amount', 'max_amount', 'max_tenure_months', 'salary_multiple', 'max_emi_income_percent'];

async function loadPolicy(db = pool) {
  const r = await db.query(`SELECT ${FIELDS.join(', ')}, updated_at FROM loan_policy WHERE id = true`);
  return r.rows[0] || {};
}

const configured = (p) => FIELDS.some((f) => p[f] !== null && p[f] !== undefined);

// GET /api/policy — rules in force (HR and employees)
router.get('/', async (req, res) => {
  try {
    const p = await loadPolicy();
    res.json({ ...p, configured: configured(p) });
  } catch (err) {
    serverError(res, err, 'get policy');
  }
});

// GET /api/policy/eligibility — what this employee may request under the rules. Nothing is estimated:
// if no rule limits the amount the answer says so.
router.get('/eligibility', requireEmployee, async (req, res) => {
  try {
    const p = await loadPolicy();
    const sal = (await pool.query('SELECT monthly_salary FROM customers WHERE id = $1 AND company_id = $2', [req.user.id, COMPANY_ID])).rows[0]?.monthly_salary;
    const salaryNeeded = p.salary_multiple != null && !sal;
    res.json({
      configured: configured(p),
      min_amount: p.min_amount, max_amount: p.max_amount, max_tenure_months: p.max_tenure_months,
      salary_multiple: p.salary_multiple,
      monthly_salary_on_record: sal ? Number(sal) : null,
      max_eligible_amount: salaryNeeded ? null : maxEligibleAmount(p, sal),
      salary_missing: salaryNeeded
    });
  } catch (err) {
    serverError(res, err, 'eligibility');
  }
});

// PUT /api/policy — HR replaces the rules. Send null / empty to clear a rule.
router.put('/', requireHR, async (req, res) => {
  const src = req.body || {};
  const next = {};
  const errors = [];
  const num = (key, { max, integer = false }) => {
    const v = src[key];
    if (v === undefined || v === null || v === '') { next[key] = null; return; }
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > max || (integer && !Number.isInteger(n))) errors.push(`${key} must be a positive ${integer ? 'whole ' : ''}number up to ${max}`);
    else next[key] = n;
  };
  num('min_amount', { max: 1e9 });
  num('max_amount', { max: 1e9 });
  num('max_tenure_months', { max: 600, integer: true });
  num('salary_multiple', { max: 1000 });
  num('max_emi_income_percent', { max: 100 });
  if (next.min_amount != null && next.max_amount != null && next.min_amount > next.max_amount) errors.push('min_amount cannot exceed max_amount');
  if (errors.length) return fail(res, 400, 'VALIDATION_ERROR', errors.join('; '));

  try {
    await pool.query(
      `UPDATE loan_policy SET min_amount = $1, max_amount = $2, max_tenure_months = $3, salary_multiple = $4,
              max_emi_income_percent = $5, updated_by = $6, updated_at = NOW() WHERE id = true`,
      [next.min_amount, next.max_amount, next.max_tenure_months, next.salary_multiple, next.max_emi_income_percent, req.user.id]);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'LOAN_POLICY_UPDATED',
      resourceType: 'loan_policy', detail: next, req });
    const p = await loadPolicy();
    res.json({ ...p, configured: configured(p) });
  } catch (err) {
    serverError(res, err, 'update policy');
  }
});

module.exports = router;
module.exports.loadPolicy = loadPolicy;
