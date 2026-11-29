const express = require('express');
const multer = require('multer');
const pool = require('../db/pool');
const { requireAuth, requireHR, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, paging, isUuid } = require('../helpers/http');
const { parseEmployeeFields } = require('../helpers/employeeFields');
const { parseCsv } = require('../helpers/csv');
const { issueInvite, issueReset, newInviteToken, invitePath } = require('../helpers/invites');
const { notify } = require('../helpers/notify');

// Corporate HR manages the employees of THIS company only. Every query is scoped by the
// server-side COMPANY_ID; employees are never addressed by a client-supplied company.
const router = express.Router();
router.use(requireAuth, requireHR);

// Not a valid bcrypt hash, so it can never match a password: invited employees cannot sign in
// until they accept the invitation (and login also requires status = 'active').
const NO_PASSWORD = '!invited-no-login';
const SETTABLE_STATUSES = ['active', 'inactive', 'suspended'];
const COLUMNS = ['employee_id', 'full_name', 'email', 'phone', 'department', 'designation', 'monthly_salary', 'date_of_joining'];
const IMPORT_MAX_ROWS = 1000;
const SORTS = {
  name: 'c.full_name', department: 'c.department', employee_id: 'c.employee_id',
  salary: 'c.monthly_salary', joined: 'c.date_of_joining', created: 'c.created_at'
};

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

function duplicateMessage(err) {
  if (err.code !== '23505') return null;
  return /email/.test(err.constraint || '') ? 'An employee with this email already exists'
    : 'An employee with this employee_id already exists';
}

// GET /api/employees/summary — headcount for the HR dashboard
router.get('/summary', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'active') AS active,
              COUNT(*) FILTER (WHERE status = 'invited') AS pending_invitations,
              COUNT(*) FILTER (WHERE status = 'inactive') AS inactive,
              COUNT(*) FILTER (WHERE status = 'suspended') AS suspended,
              COUNT(*) FILTER (WHERE employment_verified_at IS NULL AND status = 'active') AS pending_verification
         FROM customers WHERE company_id = $1`, [COMPANY_ID]);
    const n = (k) => parseInt(r.rows[0][k], 10);
    res.json({ total: n('total'), active: n('active'), pending_invitations: n('pending_invitations'),
      inactive: n('inactive'), suspended: n('suspended'), pending_verification: n('pending_verification') });
  } catch (err) {
    serverError(res, err, 'employee summary');
  }
});

// GET /api/employees — search, filter, sort, paginate
router.get('/', async (req, res) => {
  const { search, dept, status, sort, order, verification } = req.query;
  const { page, limit, offset } = paging(req.query);
  try {
    const conditions = ['c.company_id = $1'];
    const params = [COMPANY_ID];
    if (typeof search === 'string' && search.trim()) {
      params.push(`%${escapeLike(search.trim())}%`);
      conditions.push(`(c.full_name ILIKE $${params.length} OR c.employee_id ILIKE $${params.length} OR c.email ILIKE $${params.length})`);
    }
    if (typeof dept === 'string' && dept) { params.push(dept); conditions.push(`c.department = $${params.length}`); }
    if (typeof status === 'string' && status) { params.push(status); conditions.push(`c.status = $${params.length}`); }
    if (verification === 'pending') conditions.push('c.employment_verified_at IS NULL');
    if (verification === 'verified') conditions.push('c.employment_verified_at IS NOT NULL');
    const where = conditions.join(' AND ');
    const orderBy = `${SORTS[sort] || SORTS.name} ${order === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, c.id`;

    const result = await pool.query(
      `SELECT c.id, c.email, c.full_name, c.phone, c.employee_id, c.department, c.designation,
              c.monthly_salary, c.date_of_joining, c.status, c.created_at, c.employment_verified_at,
              COUNT(a.id) FILTER (WHERE a.status <> 'draft') AS total_applications,
              COUNT(a.id) FILTER (WHERE a.decided_at IS NOT NULL AND a.status <> 'rejected') AS approved_loans,
              COUNT(a.id) FILTER (WHERE a.status IN ('submitted','under_review','more_information_required')) AS pending_loans,
              COALESCE(SUM(COALESCE(a.approved_amount, a.loan_amount)) FILTER (WHERE a.decided_at IS NOT NULL AND a.status NOT IN ('rejected', 'cancelled')), 0) AS total_approved_amount
         FROM customers c
         LEFT JOIN applications a ON a.customer_id = c.id AND a.company_id = c.company_id
        WHERE ${where}
        GROUP BY c.id
        ORDER BY ${orderBy}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]);
    const count = await pool.query(`SELECT COUNT(*) FROM customers c WHERE ${where}`, params);
    const depts = await pool.query(
      `SELECT DISTINCT department FROM customers WHERE company_id = $1 AND department IS NOT NULL ORDER BY department`, [COMPANY_ID]);

    res.json({ data: result.rows, total: parseInt(count.rows[0].count, 10), page, limit,
      departments: depts.rows.map(d => d.department) });
  } catch (err) {
    serverError(res, err, 'list employees');
  }
});

// POST /api/employees/import[?dry_run=true] — bulk create from a CSV file (multipart field "file").
// Every row is validated; valid rows are created (as invited employees) in one transaction and
// failures are reported per row. dry_run=true validates only and writes nothing.
const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024, files: 1 }
}).single('file');

router.post('/import', (req, res, next) => {
  csvUpload(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return fail(res, 400, 'INVALID_FILE', err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 1 MB)' : 'Invalid upload');
    }
    next(err);
  });
}, async (req, res) => {
  const dryRun = req.query.dry_run === 'true';
  if (!req.file) return fail(res, 400, 'VALIDATION_ERROR', 'Attach a CSV file in the "file" field');
  if (!/\.csv$/i.test(req.file.originalname || '')) {
    return fail(res, 400, 'INVALID_FILE', 'Only .csv files are accepted (export spreadsheets as CSV)');
  }

  let table;
  try { table = parseCsv(req.file.buffer.toString('utf8')); }
  catch { return fail(res, 400, 'INVALID_FILE', 'The CSV file is malformed'); }
  if (table.length < 2) return fail(res, 400, 'VALIDATION_ERROR', 'The file needs a header row and at least one data row');
  if (table.length - 1 > IMPORT_MAX_ROWS) return fail(res, 400, 'VALIDATION_ERROR', `At most ${IMPORT_MAX_ROWS} rows per import`);

  const header = table[0].map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const missing = ['employee_id', 'full_name', 'email'].filter(c => !header.includes(c));
  if (missing.length) {
    return fail(res, 400, 'VALIDATION_ERROR', `Missing required column(s): ${missing.join(', ')}. Expected columns: ${COLUMNS.join(', ')}`);
  }
  const ignoredColumns = header.filter(h => h && !COLUMNS.includes(h));

  // 1) validate every row on its own
  const parsed = table.slice(1).map((cells, i) => {
    const obj = {};
    header.forEach((h, idx) => { if (COLUMNS.includes(h) && cells[idx] !== undefined) obj[h] = cells[idx]; });
    const { value, errors } = parseEmployeeFields(obj, 'import');
    return { row: i + 2, value, errors: [...errors] };
  });

  // 2) duplicates inside the file
  const seenEmail = new Map(); const seenId = new Map();
  for (const p of parsed) {
    if (p.value.email) {
      if (seenEmail.has(p.value.email)) p.errors.push(`duplicate email (also on row ${seenEmail.get(p.value.email)})`);
      else seenEmail.set(p.value.email, p.row);
    }
    if (p.value.employee_id) {
      const k = p.value.employee_id.toLowerCase();
      if (seenId.has(k)) p.errors.push(`duplicate employee_id (also on row ${seenId.get(k)})`);
      else seenId.set(k, p.row);
    }
  }

  try {
    // 3) duplicates against existing employees of this company
    const emails = parsed.map(p => p.value.email).filter(Boolean);
    const ids = parsed.map(p => p.value.employee_id).filter(Boolean);
    const existing = await pool.query(
      `SELECT email, lower(employee_id) AS employee_id FROM customers
        WHERE company_id = $1 AND (email = ANY($2) OR lower(employee_id) = ANY($3))`,
      [COMPANY_ID, emails, ids.map(i => i.toLowerCase())]);
    const takenEmail = new Set(existing.rows.map(r => r.email));
    const takenId = new Set(existing.rows.map(r => r.employee_id));
    for (const p of parsed) {
      if (p.value.email && takenEmail.has(p.value.email)) p.errors.push('an employee with this email already exists');
      if (p.value.employee_id && takenId.has(p.value.employee_id.toLowerCase())) p.errors.push('an employee with this employee_id already exists');
    }

    const valid = parsed.filter(p => p.errors.length === 0);
    const failed = parsed.filter(p => p.errors.length > 0).map(p => ({
      row: p.row, employee_id: p.value.employee_id || null, email: p.value.email || null, errors: p.errors }));

    if (dryRun || valid.length === 0) {
      return res.json({ dry_run: dryRun, total: parsed.length, valid: valid.length, created: 0, failed,
        ignored_columns: ignoredColumns, invitations: [] });
    }

    // 4) create the valid rows atomically, with an invitation each
    const client = await pool.connect();
    const invitations = [];
    const raced = [];
    try {
      await client.query('BEGIN');
      const created = [];
      for (const p of valid) {
        const v = p.value;
        const ins = await client.query(
          `INSERT INTO customers (company_id, email, password_hash, full_name, phone, employee_id,
                                  department, designation, monthly_salary, date_of_joining, status,
                                  employment_verified_at, employment_verified_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'invited', NOW(), $11)
           ON CONFLICT DO NOTHING RETURNING id`,
          [COMPANY_ID, v.email, NO_PASSWORD, v.full_name, v.phone ?? null, v.employee_id,
           v.department ?? null, v.designation ?? null, v.monthly_salary ?? null, v.date_of_joining ?? null, req.user.id]);
        if (ins.rows[0]) created.push({ id: ins.rows[0].id, p });
        else raced.push({ row: p.row, employee_id: v.employee_id, email: v.email, errors: ['created by a concurrent request'] });
      }
      if (created.length) {
        const tokens = created.map(() => newInviteToken());
        await client.query(
          `INSERT INTO password_reset_tokens (user_type, user_id, token_hash, expires_at)
           SELECT 'invite', u, h, e FROM unnest($1::uuid[], $2::text[], $3::timestamptz[]) AS t(u, h, e)`,
          [created.map(c => c.id), tokens.map(t => t.hash), tokens.map(t => t.expiresAt)]);
        created.forEach((c, i) => invitations.push({
          row: c.p.row, employee_id: c.p.value.employee_id, email: c.p.value.email, full_name: c.p.value.full_name,
          invite_path: invitePath(tokens[i].token), expires_at: tokens[i].expiresAt }));
      }
      await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYEES_IMPORTED',
        resourceType: 'employee', detail: { total: parsed.length, created: created.length, failed: failed.length + raced.length }, req, client });
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    res.status(201).json({ dry_run: false, total: parsed.length, valid: valid.length, created: invitations.length,
      failed: [...failed, ...raced], ignored_columns: ignoredColumns, invitations });
  } catch (err) {
    serverError(res, err, 'import employees');
  }
});

// POST /api/employees — create one employee and issue an invitation
router.post('/', async (req, res) => {
  const { value: v, errors } = parseEmployeeFields(req.body, 'create');
  if (errors.length) return fail(res, 400, 'VALIDATION_ERROR', errors.join('; '));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(
      `INSERT INTO customers (company_id, email, password_hash, full_name, phone, employee_id,
                              department, designation, monthly_salary, date_of_joining, status,
                              employment_verified_at, employment_verified_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'invited', NOW(), $11)
       RETURNING id, email, full_name, employee_id, department, designation, monthly_salary, date_of_joining, status, created_at, employment_verified_at`,
      [COMPANY_ID, v.email, NO_PASSWORD, v.full_name, v.phone ?? null, v.employee_id,
       v.department ?? null, v.designation ?? null, v.monthly_salary ?? null, v.date_of_joining ?? null, req.user.id]);
    const employee = ins.rows[0];
    const invite = await issueInvite(client, employee.id);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYEE_CREATED',
      resourceType: 'employee', resourceId: employee.id, detail: { employee_id: v.employee_id }, req, client });
    await client.query('COMMIT');
    res.status(201).json({ employee, invite });
  } catch (err) {
    await client.query('ROLLBACK');
    const dup = duplicateMessage(err);
    if (dup) return fail(res, 409, 'DUPLICATE', dup);
    serverError(res, err, 'create employee');
  } finally {
    client.release();
  }
});

// GET /api/employees/:id — one employee with their submitted applications
router.get('/:id', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
  try {
    const emp = await pool.query(
      `SELECT id, email, full_name, phone, address, employee_id, department, designation,
              monthly_salary, date_of_joining, date_of_birth, pan_number, status, created_at, employment_verified_at
         FROM customers WHERE id = $1 AND company_id = $2`,
      [req.params.id, COMPANY_ID]);
    if (!emp.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Employee not found');

    const apps = await pool.query(
      `SELECT id, reference, status, loan_amount, approved_amount, loan_purpose, loan_type, interest_rate,
              emi_amount, loan_tenure_months, created_at, decided_at
         FROM applications WHERE customer_id = $1 AND company_id = $2 AND status <> 'draft' ORDER BY created_at DESC`,
      [req.params.id, COMPANY_ID]);

    res.json({ ...emp.rows[0], applications: apps.rows });
  } catch (err) {
    serverError(res, err, 'get employee');
  }
});

// PATCH /api/employees/:id — edit permitted profile fields (not email, password or status)
router.patch('/:id', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
  const { value: v, errors } = parseEmployeeFields(req.body, 'patch');
  if (errors.length) return fail(res, 400, 'VALIDATION_ERROR', errors.join('; '));
  const keys = Object.keys(v);
  if (!keys.length) return fail(res, 400, 'VALIDATION_ERROR', `Provide at least one of: ${COLUMNS.filter(c => c !== 'email').join(', ')}`);

  // Column names come from parseEmployeeFields' fixed key set, never from the request body directly.
  const sets = keys.map((k, i) => `${k} = $${i + 1}`);
  try {
    const result = await pool.query(
      `UPDATE customers SET ${sets.join(', ')}, updated_at = NOW()
        WHERE id = $${keys.length + 1} AND company_id = $${keys.length + 2}
        RETURNING id, email, full_name, employee_id, department, designation, monthly_salary, date_of_joining, phone, status`,
      [...keys.map(k => v[k]), req.params.id, COMPANY_ID]);
    if (!result.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYEE_UPDATED',
      resourceType: 'employee', resourceId: req.params.id, detail: { fields: keys }, req });
    res.json(result.rows[0]);
  } catch (err) {
    const dup = duplicateMessage(err);
    if (dup) return fail(res, 409, 'DUPLICATE', dup);
    serverError(res, err, 'update employee');
  }
});

// PATCH /api/employees/:id/status — activate / deactivate / suspend access
router.patch('/:id/status', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
  const { status } = req.body || {};
  if (!SETTABLE_STATUSES.includes(status)) {
    return fail(res, 400, 'VALIDATION_ERROR', `status must be one of: ${SETTABLE_STATUSES.join(', ')}`);
  }
  try {
    // An employee who never accepted their invitation has no password: re-enabling them returns
    // them to "invited" instead of "active".
    const result = await pool.query(
      `UPDATE customers SET
         status = CASE WHEN $1::text = 'active' AND password_hash = $4 THEN 'invited' ELSE $1::text END,
         updated_at = NOW()
       WHERE id = $2 AND company_id = $3
       RETURNING id, email, full_name, status`,
      [status, req.params.id, COMPANY_ID, NO_PASSWORD]);
    if (!result.rows[0]) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYEE_STATUS_CHANGED',
      resourceType: 'employee', resourceId: req.params.id, detail: { requested: status, resulting: result.rows[0].status }, req });
    res.json(result.rows[0]);
  } catch (err) {
    serverError(res, err, 'employee status');
  }
});

// POST /api/employees/:id/invite — issue a fresh invitation link (revokes earlier ones)
router.post('/:id/invite', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const emp = await client.query(
      `SELECT id, status FROM customers WHERE id = $1 AND company_id = $2 FOR UPDATE`, [req.params.id, COMPANY_ID]);
    if (!emp.rows[0]) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Employee not found'); }
    if (emp.rows[0].status !== 'invited') {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_STATE', 'Only employees who have not accepted their invitation can be re-invited');
    }
    const invite = await issueInvite(client, req.params.id);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYEE_INVITED',
      resourceType: 'employee', resourceId: req.params.id, req, client });
    await client.query('COMMIT');
    res.json({ invite });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'invite employee');
  } finally {
    client.release();
  }
});

// POST /api/employees/:id/verify-employment — HR confirms the person works at the company.
// Until then a self-registered employee can prepare drafts but cannot submit applications.
router.post('/:id/verify-employment', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `UPDATE customers SET employment_verified_at = COALESCE(employment_verified_at, NOW()),
                             employment_verified_by = COALESCE(employment_verified_by, $3), updated_at = NOW()
        WHERE id = $1 AND company_id = $2 AND status IN ('active', 'invited')
        RETURNING id, full_name, employment_verified_at`, [req.params.id, COMPANY_ID, req.user.id]);
    if (!r.rows[0]) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Employee not found or not active'); }
    await notify(client, { customerId: r.rows[0].id, type: 'employment_verified', title: 'Your employment has been verified',
      body: 'You can now submit loan applications.' });
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYMENT_VERIFIED',
      resourceType: 'employee', resourceId: req.params.id, req, client });
    await client.query('COMMIT');
    res.json(r.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'verify employment');
  } finally {
    client.release();
  }
});

// POST /api/employees/:id/reset-password — HR issues a one-time password-reset link for an active
// employee who forgot their password (there is no email delivery; HR passes the link on).
router.post('/:id/reset-password', async (req, res) => {
  if (!isUuid(req.params.id)) return fail(res, 404, 'NOT_FOUND', 'Employee not found');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const emp = await client.query(
      `SELECT id, status FROM customers WHERE id = $1 AND company_id = $2 FOR UPDATE`, [req.params.id, COMPANY_ID]);
    if (!emp.rows[0]) { await client.query('ROLLBACK'); return fail(res, 404, 'NOT_FOUND', 'Employee not found'); }
    if (emp.rows[0].status !== 'active') {
      await client.query('ROLLBACK');
      return fail(res, 409, 'INVALID_STATE', 'Only active employees can have their password reset (invited employees need a new invitation)');
    }
    const link = await issueReset(client, req.params.id);
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'EMPLOYEE_PASSWORD_RESET_ISSUED',
      resourceType: 'employee', resourceId: req.params.id, req, client });
    await client.query('COMMIT');
    res.json({ reset: link });
  } catch (err) {
    await client.query('ROLLBACK');
    serverError(res, err, 'reset employee password');
  } finally {
    client.release();
  }
});

module.exports = router;
