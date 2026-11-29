// Integration suite: Authentication, tenant isolation, role boundaries, loan workflow (locking, transitions, reasons), documents, audit, control-plane access.
// Run through `npm test` (see tests/run-all.js and the README for prerequisites).
const root = require('path').resolve(__dirname, '..').replace(/\\/g, '/');
const HR_EMAIL = process.env.TEST_HR_EMAIL;
const HR_PASSWORD = process.env.TEST_HR_PASSWORD;
if (!HR_EMAIL || !HR_PASSWORD) { console.error('Set TEST_HR_EMAIL and TEST_HR_PASSWORD (a Corporate HR account of company 1).'); process.exit(2); }
const { Pool } = require(root + '/company-api/node_modules/pg');
const dotenv = require(root + '/company-api/node_modules/dotenv');
const fs = require('fs');
const path = require('path');

const C1 = 'http://localhost:5001', C2 = 'http://localhost:5002', CTRL = 'http://localhost:4000';
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + extra}`); };

async function call(base, method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form; else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(base + url, { method, headers, body: payload });
  const buf = Buffer.from(await r.arrayBuffer());
  let json = null; try { json = JSON.parse(buf.toString()); } catch {}
  return { status: r.status, json, buf, headers: r.headers };
}


// ---- Phase D: employees must be verified, have a complete profile, financials, a declaration and 2 documents
let HRTOKEN = null;
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
async function makeReady(token) {
  const me = (await call(C1, 'GET', '/api/auth/me', { token })).json;
  await call(C1, 'POST', `/api/employees/${me.id}/verify-employment`, { token: HRTOKEN });
  await call(C1, 'PATCH', '/api/profile', { token, body: { phone: '+91 90000 00000', address: '1 Test Street, Mumbai', date_of_birth: '1990-05-20', pan_number: 'ABCDE1234F' } });
}
async function complete(token, appId) {
  await call(C1, 'PUT', `/api/applications/${appId}`, { token, body: { loan_tenure_months: 12, monthly_income_declared: 60000, existing_monthly_obligations: 5000, accept_declaration: true } });
  for (const t of ['salary_slip', 'identity_proof']) {
    const f = new FormData(); f.append('document_type', t); f.append('file', PDF(), t + '.pdf');
    await call(C1, 'POST', `/api/documents/${appId}`, { token, form: f });
  }
}

const stamp = Date.now();
const emp = n => `phasea-${n}-${stamp}@example.test`;
const PW = 'Passw0rd-test1';

(async () => {
  const env = dotenv.parse(fs.readFileSync(root + '/company-api/.env.company1'));
  const db = new Pool({ connectionString: env.DATABASE_URL });
  const uploadDir = path.resolve(root + '/company-api', env.UPLOAD_DIR || './uploads');

  // ---------- authentication ----------
  let r = await call(C1, 'POST', '/api/auth/login', { body: { email: HR_EMAIL, password: HR_PASSWORD, user_type: 'staff' } });
  check('HR login (staff) -> corporate_hr', r.status === 200 && r.json?.user?.role === 'corporate_hr', JSON.stringify(r.json));
  const hr = r.json?.token; HRTOKEN = hr;

  r = await call(C1, 'POST', '/api/auth/login', { body: { email: HR_EMAIL, password: 'wrong-password', user_type: 'staff' } });
  check('wrong password -> 401', r.status === 401 && r.json?.code === 'INVALID_CREDENTIALS', JSON.stringify(r.json));

  let last;
  for (let i = 0; i < 6; i++) last = await call(C1, 'POST', '/api/auth/login', { body: { email: `ghost-${stamp}@example.test`, password: 'x' + i } });
  check('6th failed login for same email -> 429 lockout', last.status === 429, `status ${last.status}`);

  r = await call(C1, 'POST', '/api/auth/register', { body: { email: emp('a'), password: '1234567', full_name: 'Weak Pw' } });
  check('register: weak password rejected', r.status === 400, JSON.stringify(r.json));

  r = await call(C1, 'POST', '/api/auth/register', { body: { email: emp('a'), password: PW, full_name: 'Phasea A', role: 'corporate_hr' } });
  check('register employee A -> role employee (client role ignored)', r.status === 201 && r.json?.user?.role === 'employee', JSON.stringify(r.json));
  const ta = r.json?.token; await makeReady(ta);
  r = await call(C1, 'POST', '/api/auth/register', { body: { email: emp('b'), password: PW, full_name: 'Phasea B' } });
  const tb = r.json?.token; await makeReady(tb);
  r = await call(C1, 'POST', '/api/auth/login', { body: { email: emp('a'), password: PW } });
  check('employee login works after registration', r.status === 200 && r.json?.user?.role === 'employee', JSON.stringify(r.json));
  r = await call(C1, 'GET', '/api/auth/me', { token: ta });
  check('/me returns employee profile', r.status === 200 && r.json?.email === emp('a'), JSON.stringify(r.json));

  // employee cannot use the staff login path
  r = await call(C1, 'POST', '/api/auth/login', { body: { email: emp('a'), password: PW, user_type: 'staff' } });
  check('employee cannot log in as staff', r.status === 401, `status ${r.status}`);

  // ---------- cross-company / token integrity ----------
  r = await call(C2, 'GET', '/api/applications', { token: hr });
  check('company-1 HR token rejected by company-2 API', r.status === 401, `status ${r.status} ${JSON.stringify(r.json)}`);
  r = await call(C1, 'GET', '/api/applications', { token: hr + 'x' });
  check('tampered token rejected', r.status === 401, `status ${r.status}`);
  r = await call(C1, 'GET', '/api/applications');
  check('no token rejected', r.status === 401, `status ${r.status}`);

  // ---------- employee workflow ----------
  r = await call(C1, 'POST', '/api/applications', { token: ta, body: { loan_amount: -5, loan_purpose: 'x' } });
  check('draft with invalid amount/purpose -> 400', r.status === 400, JSON.stringify(r.json));
  r = await call(C1, 'POST', '/api/applications', { token: ta, body: { loan_amount: 50000, loan_purpose: 'Medical expenses', loan_tenure_months: 12 } });
  check('employee creates draft', r.status === 201 && r.json?.status === 'draft', JSON.stringify(r.json));
  const app1 = r.json?.id;
  r = await call(C1, 'PUT', `/api/applications/${app1}`, { token: ta, body: { loan_amount: 60000 } });
  check('employee edits own draft', r.status === 200 && Number(r.json?.loan_amount) === 60000, JSON.stringify(r.json));
  r = await call(C1, 'PUT', `/api/applications/${app1}`, { token: tb, body: { loan_amount: 1 } });
  check('employee B cannot edit employee A draft', r.status === 404, `status ${r.status}`);
  r = await call(C1, 'GET', `/api/applications/${app1}`, { token: tb });
  check('employee B cannot read employee A application', r.status === 404, `status ${r.status}`);
  r = await call(C1, 'GET', `/api/applications/${app1}`, { token: hr });
  check('HR cannot see an employee draft', r.status === 404, `status ${r.status}`);

  // documents
  const pdf = new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
  let form = new FormData(); form.append('file', pdf, 'salary-slip.pdf');
  r = await call(C1, 'POST', `/api/documents/${app1}`, { token: ta, form });
  check('employee uploads valid PDF', r.status === 201, JSON.stringify(r.json));
  const doc1 = r.json?.id;
  form = new FormData(); form.append('file', new Blob(['this is not a pdf at all'], { type: 'application/pdf' }), 'fake.pdf');
  r = await call(C1, 'POST', `/api/documents/${app1}`, { token: ta, form });
  check('fake PDF (bad signature) rejected', r.status === 400 && r.json?.code === 'INVALID_FILE', JSON.stringify(r.json));
  form = new FormData(); form.append('file', new Blob(['<script>'], { type: 'text/html' }), 'x.html');
  r = await call(C1, 'POST', `/api/documents/${app1}`, { token: ta, form });
  check('HTML upload rejected by type', r.status === 400, JSON.stringify(r.json));
  form = new FormData(); form.append('file', pdf, 'a.pdf');
  r = await call(C1, 'POST', `/api/documents/${app1}`, { token: hr, form });
  check('HR cannot upload employee documents', r.status === 403, `status ${r.status}`);
  form = new FormData(); form.append('file', pdf, 'a.pdf');
  r = await call(C1, 'POST', `/api/documents/${app1}`, { token: tb, form });
  check('employee B cannot upload to A application', r.status === 404, `status ${r.status}`);

  // concurrent duplicate submit
  await complete(ta, app1);
  const [s1, s2] = await Promise.all([
    call(C1, 'POST', `/api/applications/${app1}/submit`, { token: ta }),
    call(C1, 'POST', `/api/applications/${app1}/submit`, { token: ta })]);
  check('duplicate concurrent submit: exactly one succeeds', [s1.status, s2.status].sort().join() === '200,409', `${s1.status},${s2.status}`);
  const hist = await db.query("select count(*) c from application_status_history where application_id=$1 and to_status='submitted'", [app1]);
  check('only one "submitted" history row written', hist.rows[0].c === '1', hist.rows[0].c);
  form = new FormData(); form.append('file', pdf, 'late.pdf');
  r = await call(C1, 'POST', `/api/documents/${app1}`, { token: ta, form });
  check('no uploads after submission', r.status === 409, `status ${r.status}`);

  // documents: download rules
  r = await call(C1, 'GET', `/api/documents/${app1}/${doc1}`, { token: hr });
  check('HR downloads submitted application document', r.status === 200 && r.buf.toString().startsWith('%PDF'), `status ${r.status}`);
  check('download sends nosniff + attachment', r.headers.get('x-content-type-options') === 'nosniff' && /attachment/.test(r.headers.get('content-disposition') || ''));
  r = await call(C1, 'GET', `/api/documents/${app1}/${doc1}`, { token: tb });
  check('employee B cannot download A document', r.status === 404, `status ${r.status}`);

  // ---------- HR workflow ----------
  r = await call(C1, 'GET', '/api/applications?limit=1000', { token: hr });
  check('HR list works, limit clamped to 100', r.status === 200 && r.json?.limit === 100 && !r.json.data.some(a => a.status === 'draft'), JSON.stringify(r.json?.limit));
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: ta, body: { action: 'approve' } });
  check('employee cannot approve own application', r.status === 403, `status ${r.status}`);
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'approve' } });
  check('approve straight from submitted -> 409 INVALID_TRANSITION', r.status === 409 && r.json?.code === 'INVALID_TRANSITION', JSON.stringify(r.json));
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'set_status', status: 'approved' } });
  check('arbitrary status action rejected', r.status === 400, JSON.stringify(r.json));
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'review' } });
  check('HR starts review', r.status === 200 && r.json?.status === 'under_review', JSON.stringify(r.json));
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'reject' } });
  check('reject without reason -> 400 REASON_REQUIRED', r.status === 400 && r.json?.code === 'REASON_REQUIRED', JSON.stringify(r.json));
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'reject', note: 'Insufficient tenure' } });
  check('reject with reason', r.status === 200 && r.json?.status === 'rejected', JSON.stringify(r.json));
  r = await call(C1, 'POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'approve' } });
  check('cannot approve after rejection -> 409', r.status === 409, `status ${r.status}`);

  // concurrent conflicting decisions on a second application
  r = await call(C1, 'POST', '/api/applications', { token: ta, body: { loan_amount: 20000, loan_purpose: 'Home repair' } });
  const app2 = r.json?.id;
  await complete(ta, app2);
  await call(C1, 'POST', `/api/applications/${app2}/submit`, { token: ta });
  await call(C1, 'POST', `/api/applications/${app2}/decision`, { token: hr, body: { action: 'review' } });
  const [d1, d2] = await Promise.all([
    call(C1, 'POST', `/api/applications/${app2}/decision`, { token: hr, body: { action: 'approve', note: 'ok', approved_amount: 20000, interest_rate: 10 } }),
    call(C1, 'POST', `/api/applications/${app2}/decision`, { token: hr, body: { action: 'reject', note: 'conflicting' } })]);
  check('concurrent approve vs reject: exactly one wins', [d1.status, d2.status].sort().join() === '200,409', `${d1.status},${d2.status}`);
  const fin = await db.query('select status from applications where id=$1', [app2]);
  const dh = await db.query("select count(*) c from application_status_history where application_id=$1 and to_status in ('approved','rejected')", [app2]);
  check('final state consistent with a single decision row', ['approved', 'rejected'].includes(fin.rows[0].status) && dh.rows[0].c === '1', `${fin.rows[0].status} ${dh.rows[0].c}`);

  // more-information loop
  r = await call(C1, 'POST', '/api/applications', { token: tb, body: { loan_amount: 15000, loan_purpose: 'Education fees' } });
  const app3 = r.json?.id;
  await complete(tb, app3);
  await call(C1, 'POST', `/api/applications/${app3}/submit`, { token: tb });
  r = await call(C1, 'POST', `/api/applications/${app3}/decision`, { token: hr, body: { action: 'more_info', note: 'Attach latest payslip' } });
  check('HR requests more information', r.status === 200 && r.json?.status === 'more_information_required', JSON.stringify(r.json));
  r = await call(C1, 'POST', `/api/applications/${app3}/submit`, { token: tb });
  check('employee resubmits after info request', r.status === 200, JSON.stringify(r.json));

  // ---------- role boundaries ----------
  for (const p of ['/api/employees', '/api/audit', '/api/users', '/api/reports/summary']) {
    r = await call(C1, 'GET', p, { token: ta });
    check(`employee blocked from ${p}`, r.status === 403, `status ${r.status}`);
  }
  r = await call(C1, 'GET', '/api/employees', { token: hr });
  check('HR can list employees', r.status === 200 && Array.isArray(r.json?.data), `status ${r.status}`);
  r = await call(C1, 'GET', '/api/users', { token: hr });
  check('HR lists HR accounts only (corporate_hr)', r.status === 200 && r.json.every(u => u.role === 'corporate_hr'), JSON.stringify(r.json).slice(0, 200));
  const me = (await call(C1, 'GET', '/api/auth/me', { token: hr })).json;
  r = await call(C1, 'PATCH', `/api/users/${me.id}`, { token: hr, body: { status: 'inactive' } });
  check('HR cannot deactivate self', r.status === 400, `status ${r.status}`);
  r = await call(C1, 'PATCH', `/api/users/${me.id}`, { token: hr, body: { role: 'super_admin' } });
  check('HR cannot set role via PATCH', r.status === 400, `status ${r.status}`);

  // ---------- audit ----------
  r = await call(C1, 'GET', '/api/audit?action=APPLICATION_REJECTED', { token: hr });
  check('HR audit view shows new events (audit_log fix)', r.status === 200 && r.json?.data?.some(e => e.resource_id === app1 && e.outcome === 'success' && e.correlation_id), JSON.stringify(r.json?.data?.slice(0, 1)));
  r = await call(C1, 'GET', '/api/audit?action=LOGIN_FAILED', { token: hr });
  check('failed logins are audited (outcome=failure)', r.json?.data?.some(e => e.outcome === 'failure'), JSON.stringify(r.json?.data?.slice(0, 1)));
  r = await call(C1, 'GET', '/api/audit?action=DOCUMENT_DOWNLOADED', { token: hr });
  check('document download audited', r.json?.data?.some(e => e.detail?.application_id === app1));
  const leaked = await db.query("select count(*) c from audit_log where detail::text ~* '(password|jwt|\\$2[aby]\\$)'");
  check('no password/token material in audit_log detail', leaked.rows[0].c === '0', leaked.rows[0].c);
  let tamper = false; try { await db.query("update audit_log set action='X' where id in (select id from audit_log limit 1)"); } catch { tamper = true; }
  check('audit_log UPDATE blocked by trigger', tamper);

  // ---------- deactivated account loses access immediately ----------
  await db.query("update customers set status='inactive' where email=$1", [emp('b')]);
  r = await call(C1, 'GET', '/api/applications', { token: tb });
  check('deactivated employee token stops working at once', r.status === 401 && r.json?.code === 'ACCOUNT_INACTIVE', JSON.stringify(r.json));

  // ---------- malformed input ----------
  r = await fetch(C1 + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  check('malformed JSON -> 400, no stack trace', r.status === 400 && !(await r.text()).includes(' at '));

  // ---------- control plane ----------
  let sa;
  if (process.env.TEST_SUPER_ADMIN_EMAIL && process.env.TEST_SUPER_ADMIN_PASSWORD) {
    r = await call(CTRL, 'POST', '/api/auth/login', { body: { email: process.env.TEST_SUPER_ADMIN_EMAIL, password: process.env.TEST_SUPER_ADMIN_PASSWORD } });
    check('Super Admin login', r.status === 200 && !!r.json?.data?.token, JSON.stringify(r.json));
    sa = r.json?.data?.token;
  } else {
    // No Super Admin password supplied: sign a token with the control-api's own code (local development only).
    // The login path itself is then NOT exercised; set TEST_SUPER_ADMIN_EMAIL / TEST_SUPER_ADMIN_PASSWORD to cover it.
    require(root + '/control-api/node_modules/dotenv').config({ path: root + '/control-api/.env' });
    const ctrlPool = require(root + '/control-api/src/db/pool');
    const { signAdminToken } = require(root + '/control-api/src/middleware/auth');
    const admin = (await ctrlPool.query("select id,email,full_name from super_admins where status='active' limit 1")).rows[0];
    sa = signAdminToken(admin);
    await ctrlPool.end();
    console.log('NOTE  TEST_SUPER_ADMIN_* not set: using a locally signed Super Admin token (login path not exercised)');
  }
  r = await call(CTRL, 'GET', '/api/dashboard/global', { token: sa });
  check('Super Admin dashboard (aggregate)', r.status === 200, `status ${r.status}`);
  for (const p of ['/api/loan-approvals', '/api/employees/companies/x', '/api/employees/x/loans']) {
    r = await call(CTRL, 'GET', p, { token: sa });
    check(`removed Super Admin route ${p} -> 404`, r.status === 404, `status ${r.status}`);
  }
  r = await call(CTRL, 'GET', '/api/companies', { token: hr });
  check('company HR token rejected by control API', r.status === 401, `status ${r.status}`);
  r = await call(C1, 'GET', '/api/applications', { token: sa });
  check('Super Admin token rejected by company API', r.status === 401, `status ${r.status}`);
  r = await call(CTRL, 'POST', '/api/dashboard/metrics/00000000-0000-0000-0000-000000000000', { body: { total_applications: 99999 } });
  check('metrics push without key refused (503 unconfigured)', r.status === 503 || r.status === 401, `status ${r.status}`);
  r = await call(CTRL, 'POST', '/api/dashboard/metrics/00000000-0000-0000-0000-000000000000', { token: sa, body: {} });
  check('metrics push with Super Admin token but no key refused', r.status === 503 || r.status === 401, `status ${r.status}`);
  r = await call(CTRL, 'POST', '/api/auth/seed', { body: { email: 'x@example.test', password: 'long-enough-password', full_name: 'X' } });
  check('seed route unusable without seed key', r.status === 403, `status ${r.status} ${JSON.stringify(r.json)}`);

  // ---------- cleanup of test data ----------
  const ids = (await db.query('select id from customers where email like $1', [`phasea-%-${stamp}@example.test`])).rows.map(x => x.id);
  if (ids.length) {
    const files = (await db.query('select stored_name from documents where customer_id = any($1)', [ids])).rows;
    files.forEach(f => fs.rmSync(path.join(uploadDir, f.stored_name), { force: true }));
    await db.query('delete from documents where customer_id = any($1)', [ids]);
    await db.query('delete from application_status_history where application_id in (select id from applications where customer_id = any($1))', [ids]);
    await db.query('delete from applications where customer_id = any($1)', [ids]);
    await db.query('delete from customers where id = any($1)', [ids]);
  }
  await db.end();
  const failed = results.filter(x => !x).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST RUNNER ERROR', e); process.exit(2); });
