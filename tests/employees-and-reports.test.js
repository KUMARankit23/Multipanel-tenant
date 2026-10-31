// Integration suite: HR employee management, invitations, CSV import, reports and CSV export (formula safety).
// Run through `npm test` (see tests/run-all.js and the README for prerequisites).
const root = require('path').resolve(__dirname, '..').replace(/\\/g, '/');
const HR_EMAIL = process.env.TEST_HR_EMAIL;
const HR_PASSWORD = process.env.TEST_HR_PASSWORD;
if (!HR_EMAIL || !HR_PASSWORD) { console.error('Set TEST_HR_EMAIL and TEST_HR_PASSWORD (a Corporate HR account of company 1).'); process.exit(2); }
const { Pool } = require(root + '/company-api/node_modules/pg');
const dotenv = require(root + '/company-api/node_modules/dotenv');
const fs = require('fs');

const C1 = 'http://localhost:5001';
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + String(extra).slice(0, 400)}`); };

async function call(method, url, { token, body, form, base = C1 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form; else if (body !== undefined && method !== 'GET') { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(base + url, { method, headers, body: payload });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text, headers: r.headers };
}
const csvForm = (name, content) => { const f = new FormData(); f.append('file', new Blob([content], { type: 'text/csv' }), name); return f; };
const tokenOf = (invitePath) => decodeURIComponent((invitePath.split('#token=')[1] || ''));


// ---- Phase D: complete an application (financials, declaration, 2 documents) and the employee profile
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
async function profileFor(token) {
  await call('PATCH', '/api/profile', { token, body: { phone: '+91 90000 00000', address: '1 Test Street, Mumbai', date_of_birth: '1990-05-20', pan_number: 'ABCDE1234F' } });
}
async function complete(token, appId) {
  await call('PUT', `/api/applications/${appId}`, { token, body: { loan_tenure_months: 12, monthly_income_declared: 60000, accept_declaration: true } });
  for (const t of ['salary_slip', 'identity_proof']) {
    const f = new FormData(); f.append('document_type', t); f.append('file', PDF(), t + '.pdf');
    await call('POST', `/api/documents/${appId}`, { token, form: f });
  }
}

const stamp = Date.now();
const em = (n) => `phasec-${n}-${stamp}@example.test`;
const eid = (n) => `PC${stamp}-${n}`;
const PW = 'Passw0rd-phasec1';

(async () => {
  const env = dotenv.parse(fs.readFileSync(root + '/company-api/.env.company1'));
  const db = new Pool({ connectionString: env.DATABASE_URL });
  const env2 = dotenv.parse(fs.readFileSync(root + '/company-api/.env.company2'));
  const db2 = new Pool({ connectionString: env2.DATABASE_URL });

  try {
    let r = await call('POST', '/api/auth/login', { body: { email: HR_EMAIL, password: HR_PASSWORD, user_type: 'staff' } });
    const hr = r.json?.token;
    check('HR login', r.status === 200 && !!hr, r.text);

    // ---------- summary + auth ----------
    r = await call('GET', '/api/employees/summary', { token: hr });
    check('headcount summary has total/active/pending_invitations', r.status === 200 && ['total', 'active', 'pending_invitations'].every(k => Number.isInteger(r.json?.[k])), r.text);
    const before = r.json;

    // ---------- create ----------
    r = await call('POST', '/api/employees', { token: hr, body: { employee_id: eid('A'), full_name: 'Phasec Alpha', email: em('a').toUpperCase(), department: 'Finance', designation: 'Analyst', monthly_salary: 72000, date_of_joining: '2023-04-01', phone: '+91 98765 43210' } });
    check('HR creates employee -> invited + invite link', r.status === 201 && r.json?.employee?.status === 'invited' && /^\/accept-invite#token=/.test(r.json?.invite?.path || ''), r.text);
    check('email stored lowercase', r.json?.employee?.email === em('a'));
    const empA = r.json?.employee?.id; const inviteA = r.json?.invite?.path;
    const tokA = tokenOf(inviteA);
    const stored = await db.query("select token_hash from password_reset_tokens where user_id=$1 and user_type='invite'", [empA]);
    check('invite token is stored hashed only', stored.rows.length === 1 && stored.rows[0].token_hash !== tokA && !stored.rows[0].token_hash.includes(tokA));

    r = await call('POST', '/api/employees', { token: hr, body: { employee_id: eid('B'), full_name: '=cmd|calc', email: 'bad', monthly_salary: -5, date_of_joining: '2024-02-31' } });
    check('create validates: formula name, bad email, salary, impossible date', r.status === 400 && /formula|= \+ - @/.test(r.json?.error) && /email/.test(r.json.error) && /monthly_salary/.test(r.json.error) && /date_of_joining/.test(r.json.error), r.text);
    r = await call('POST', '/api/employees', { token: hr, body: { employee_id: eid('C'), full_name: 'Dup Mail', email: em('a') } });
    check('duplicate email -> 409', r.status === 409 && /email/.test(r.json?.error), r.text);
    r = await call('POST', '/api/employees', { token: hr, body: { employee_id: eid('A'), full_name: 'Dup Id', email: em('dupid') } });
    check('duplicate employee_id -> 409 (DB-enforced)', r.status === 409 && /employee_id/.test(r.json?.error), r.text);
    const [c1, c2] = await Promise.all([
      call('POST', '/api/employees', { token: hr, body: { employee_id: eid('R'), full_name: 'Race One', email: em('r1') } }),
      call('POST', '/api/employees', { token: hr, body: { employee_id: eid('R'), full_name: 'Race Two', email: em('r2') } })]);
    check('concurrent creates with same employee_id: exactly one wins', [c1.status, c2.status].sort().join() === '201,409', `${c1.status},${c2.status}`);

    // ---------- invitation flow ----------
    r = await call('POST', '/api/auth/login', { body: { email: em('a'), password: PW } });
    check('invited employee cannot sign in yet', r.status === 401);
    r = await call('POST', '/api/auth/accept-invite', { body: { token: 'x'.repeat(30), password: PW } });
    check('unknown invite token rejected', r.status === 400 && r.json?.code === 'INVALID_INVITE');
    r = await call('POST', '/api/auth/accept-invite', { body: { token: tokA, password: 'short' } });
    check('weak password rejected without consuming the token', r.status === 400 && r.json?.code === 'VALIDATION_ERROR');
    r = await call('POST', '/api/auth/accept-invite', { body: { token: tokA, password: PW } });
    check('valid invite -> signed in as employee', r.status === 200 && r.json?.user?.role === 'employee' && !!r.json?.token, r.text);
    const empAToken = r.json?.token;
    r = await call('POST', '/api/auth/accept-invite', { body: { token: tokA, password: PW } });
    check('invite is single-use', r.status === 400);
    r = await call('POST', '/api/auth/login', { body: { email: em('a'), password: PW } });
    check('employee can now log in', r.status === 200);
    r = await call('POST', `/api/employees/${empA}/invite`, { token: hr });
    check('cannot re-invite an active employee (409)', r.status === 409);

    // second employee: re-invite revokes old link; expiry honoured
    r = await call('POST', '/api/employees', { token: hr, body: { employee_id: eid('D'), full_name: 'Phasec Delta', email: em('d') } });
    const empD = r.json?.employee?.id; const oldTok = tokenOf(r.json?.invite?.path);
    r = await call('POST', `/api/employees/${empD}/invite`, { token: hr });
    const newTok = tokenOf(r.json?.invite?.path);
    check('re-invite issues a different link', r.status === 200 && newTok && newTok !== oldTok);
    r = await call('POST', '/api/auth/accept-invite', { body: { token: oldTok, password: PW } });
    check('old invite link is revoked', r.status === 400);
    await db.query("update password_reset_tokens set expires_at = now() - interval '1 minute' where user_id=$1 and used_at is null", [empD]);
    r = await call('POST', '/api/auth/accept-invite', { body: { token: newTok, password: PW } });
    check('expired invite rejected', r.status === 400);

    // ---------- permissions ----------
    for (const [m, p] of [['POST', '/api/employees'], ['GET', '/api/employees/summary'], ['PATCH', `/api/employees/${empA}`], ['POST', '/api/employees/import']]) {
      r = await call(m, p, { token: empAToken, body: {} });
      check(`employee blocked from ${m} ${p.replace(empA, ':id')}`, r.status === 403, `status ${r.status}`);
    }
    const other = (await db2.query('select id from customers limit 1')).rows[0];
    r = await call('GET', `/api/employees/${other.id}`, { token: hr });
    check("HR cannot read another company's employee (404)", r.status === 404);
    r = await call('PATCH', `/api/employees/${other.id}`, { token: hr, body: { department: 'Hacked' } });
    check("HR cannot edit another company's employee (404)", r.status === 404);
    const hit = await db2.query("select 1 from customers where id=$1 and department='Hacked'", [other.id]);
    check('other company data untouched', hit.rowCount === 0);

    // ---------- edit ----------
    r = await call('PATCH', `/api/employees/${empA}`, { token: hr, body: { department: 'Treasury', monthly_salary: '80500.256', phone: '' } });
    check('edit updates fields, rounds salary, blank phone clears it', r.status === 200 && r.json?.department === 'Treasury' && Number(r.json?.monthly_salary) === 80500.26 && r.json?.phone === null, r.text);
    r = await call('PATCH', `/api/employees/${empA}`, { token: hr, body: { email: 'hijack@example.test', status: 'active', password_hash: 'x' } });
    check('edit cannot change email/status/password (nothing editable supplied -> 400)', r.status === 400);
    const still = (await db.query('select email from customers where id=$1', [empA])).rows[0].email;
    check('email unchanged', still === em('a'));
    r = await call('PATCH', `/api/employees/${empA}`, { token: hr, body: { employee_id: eid('D') } });
    check('edit to an existing employee_id -> 409', r.status === 409);
    r = await call('PATCH', `/api/employees/${empA}`, { token: hr, body: { full_name: '', department: '@evil' } });
    check('edit validation errors reported', r.status === 400);

    // ---------- status / deactivate ----------
    r = await call('PATCH', `/api/employees/${empA}/status`, { token: hr, body: { status: 'inactive' } });
    check('deactivate employee', r.status === 200 && r.json?.status === 'inactive');
    r = await call('GET', '/api/applications', { token: empAToken });
    check('deactivated employee token stops working immediately', r.status === 401 && r.json?.code === 'ACCOUNT_INACTIVE');
    r = await call('POST', '/api/auth/login', { body: { email: em('a'), password: PW } });
    check('deactivated employee cannot log in', r.status === 401);
    r = await call('PATCH', `/api/employees/${empA}/status`, { token: hr, body: { status: 'active' } });
    check('reactivate employee', r.status === 200 && r.json?.status === 'active');
    r = await call('PATCH', `/api/employees/${empD}/status`, { token: hr, body: { status: 'active' } });
    check('never-accepted employee cannot be activated (stays invited)', r.status === 200 && r.json?.status === 'invited');
    r = await call('PATCH', `/api/employees/${empA}/status`, { token: hr, body: { status: 'deleted' } });
    check('invalid status -> 400', r.status === 400);

    // ---------- list / search / sort ----------
    r = await call('GET', `/api/employees?search=${encodeURIComponent('Phasec Alpha')}`, { token: hr });
    check('search by name', r.status === 200 && r.json.data.length === 1 && r.json.data[0].id === empA, r.text);
    r = await call('GET', `/api/employees?search=${encodeURIComponent(eid('A'))}`, { token: hr });
    check('search by employee id', r.json?.data?.length === 1);
    r = await call('GET', `/api/employees?search=${encodeURIComponent('%')}`, { token: hr });
    check('LIKE wildcards in search are escaped', r.status === 200 && r.json.data.length === 0, r.json?.data?.length);
    r = await call('GET', '/api/employees?status=invited&sort=name&order=desc&limit=500', { token: hr });
    check('status filter + sort + limit clamp', r.status === 200 && r.json.limit === 100 && r.json.data.every(e => e.status === 'invited'));
    r = await call('GET', '/api/employees?sort=password_hash;drop', { token: hr });
    check('unknown sort key is ignored safely', r.status === 200);

    // ---------- bulk import ----------
    const header = 'employee_id,full_name,email,phone,department,designation,monthly_salary,date_of_joining';
    const rows = [
      `${eid('I1')},Import One,${em('i1')},,Sales,Exec,40000,2022-01-10`,                         // row 2 valid
      `${eid('I2')},Import Two,${em('i2')},+91 90000 11111,Ops,Lead,55000.5,2024-01-15`,          // row 3 valid
      `${eid('I3')},Import Three,${em('i3')},,,,,`,                                                // row 4 valid minimal
      `${eid('I4')},Bad Mail,not-an-email,,,,,`,                                                    // row 5
      `${eid('I5')},"=HYPERLINK(""http://x"")",${em('i5')},,,,,`,                                   // row 6 formula
      `${eid('I6')},Dup Mail In File,${em('i1')},,,,,`,                                             // row 7
      `${eid('I1')},Dup Id In File,${em('i7')},,,,,`,                                               // row 8
      `${eid('I8')},Already There,${em('a')},,,,,`,                                                 // row 9 exists in DB
      `${eid('I9')},Bad Date,${em('i9')},,,,,2024-13-45`,                                           // row 10
      `${eid('I10')},Bad Salary,${em('i10')},,,,abc,`,                                              // row 11
    ];
    const csv = [header, ...rows].join('\r\n');
    r = await call('POST', '/api/employees/import?dry_run=true', { token: hr, form: csvForm('staff.csv', csv) });
    check('dry run validates every row: 3 valid, 7 failed, nothing created',
      r.status === 200 && r.json.total === 10 && r.json.valid === 3 && r.json.failed.length === 7 && r.json.created === 0, r.text);
    const failedRows = (r.json?.failed || []).map(f => f.row).join();
    check('failures carry the file row numbers', failedRows === '5,6,7,8,9,10,11', failedRows);
    const errText = JSON.stringify(r.json?.failed || []);
    check('errors explain each problem (email, formula, duplicates, existing, date, salary)',
      /valid email/.test(errText) && /= \+ - @/.test(errText) && /duplicate email/.test(errText) && /duplicate employee_id/.test(errText) &&
      /already exists/.test(errText) && /date_of_joining/.test(errText) && /monthly_salary/.test(errText), errText);
    const dry = await db.query("select count(*) c from customers where email like $1", [`phasec-i%-${stamp}@%`]);
    check('dry run wrote nothing', dry.rows[0].c === '0');

    r = await call('POST', '/api/employees/import', { token: hr, form: csvForm('staff.csv', csv) });
    check('import creates the 3 valid rows with invitations', r.status === 201 && r.json.created === 3 && r.json.invitations.length === 3 && r.json.failed.length === 7, r.text.slice(0, 300));
    const imported = r.json?.invitations || [];
    const q = await db.query("select status from customers where email like $1", [`phasec-i%-${stamp}@%`]);
    check('imported employees are invited, not active', q.rows.length === 3 && q.rows.every(x => x.status === 'invited'));
    r = await call('POST', '/api/auth/accept-invite', { body: { token: tokenOf(imported[0].invite_path), password: PW } });
    check('an imported employee can accept their invite', r.status === 200);
    r = await call('POST', '/api/employees/import', { token: hr, form: csvForm('staff.csv', csv) });
    check('re-importing the same file creates nothing (all duplicates)', r.status === 200 && r.json.created === 0 && r.json.failed.length === 10, `${r.status} ${r.text.slice(0, 200)}`);
    r = await call('POST', '/api/employees/import', { token: hr, form: csvForm('staff.xlsx', csv) });
    check('.xlsx rejected (CSV only)', r.status === 400 && r.json?.code === 'INVALID_FILE');
    r = await call('POST', '/api/employees/import', { token: hr, form: csvForm('x.csv', 'name,mail\nA,b') });
    check('missing required columns reported', r.status === 400 && /employee_id/.test(r.json?.error));
    r = await call('POST', '/api/employees/import', { token: hr, form: csvForm('x.csv', header + '\r\n' + Array.from({ length: 1001 }, (_, i) => `X${i},N${i},x${i}@e.test,,,,,`).join('\r\n')) });
    check('more than 1000 rows rejected', r.status === 400);
    r = await call('POST', '/api/employees/import', { token: hr, form: csvForm('x.csv', header + '\r\n"unterminated') });
    check('malformed CSV rejected cleanly', r.status === 400);
    r = await call('POST', '/api/employees/import', { token: hr });
    check('import without a file -> 400', r.status === 400);

    // ---------- applications for reports ----------
    const mkApp = async (token, purpose, amount) => {
      const a = await call('POST', '/api/applications', { token, body: { loan_amount: amount, loan_purpose: purpose, loan_tenure_months: 12 } });
      await complete(token, a.json.id);
      await call('POST', `/api/applications/${a.json.id}/submit`, { token });
      return a.json.id;
    };
    const login = async (email) => (await call('POST', '/api/auth/login', { body: { email, password: PW } })).json.token;
    const tA = await login(em('a'));
    const tI1 = await login(em('i1'));
    await profileFor(tA); await profileFor(tI1);
    const app1 = await mkApp(tA, '=1+1 formula purpose', 10000);
    const app2 = await mkApp(tI1, 'Second purpose', 30000);
    await call('POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'review' } });
    await call('POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'approve', note: 'ok', approved_amount: 10000, interest_rate: 12 } });
    await call('POST', `/api/applications/${app2}/decision`, { token: hr, body: { action: 'review' } });
    await call('POST', `/api/applications/${app2}/decision`, { token: hr, body: { action: 'reject', note: 'policy limit exceeded' } });
    const draftId = (await call('POST', '/api/applications', { token: tA, body: { loan_amount: 999, loan_purpose: 'private draft' } })).json.id;

    const today = (await db.query('select current_date::text d')).rows[0].d; // the database's own date (UTC and local dates differ around midnight)
    r = await call('GET', `/api/reports/summary?from=${today}&to=${today}`, { token: hr });
    const m = r.json?.metrics;
    check('summary: counts for today include our approved + rejected (drafts excluded)',
      r.status === 200 && Number(r.json.applications.approved) >= 1 && Number(r.json.applications.rejected) >= 1, r.text.slice(0, 300));
    check('summary: approval/rejection rate computed from decided applications',
      m && m.decided >= 2 && m.approval_rate === Math.round((Number(r.json.applications.approved) / m.decided) * 1000) / 10 && m.approval_rate + m.rejection_rate === 100, JSON.stringify(m));
    check('summary: requested amounts exclude drafts; approved amount reflects recorded terms',
      m && m.requested_amount >= 40000 && m.requested_amount_on_approved >= 10000 && m.approved_amount >= 10000, JSON.stringify(m));
    check('summary: participation + trend present', m?.participating_employees >= 2 && m.active_employees >= 2 && r.json.trend.length >= 1 && r.json.trend.at(-1).month === today.slice(0, 7), JSON.stringify(r.json?.trend));
    r = await call('GET', '/api/reports/summary?from=garbage', { token: hr });
    check('bad date filter -> 400', r.status === 400);
    r = await call('GET', `/api/reports/applications?from=${today}&limit=500`, { token: hr });
    check('report list excludes drafts and clamps limit', r.status === 200 && r.json.limit === 100 && !r.json.data.some(x => x.id === draftId));

    // ---------- export ----------
    r = await call('GET', `/api/reports/applications/export?from=${today}`, { token: hr });
    check('CSV export returns an attachment', r.status === 200 && /text\/csv/.test(r.headers.get('content-type')) && /attachment/.test(r.headers.get('content-disposition')), `${r.status}`);
    check("export neutralises formula cells (=1+1... -> '=1+1...)", r.text.includes("'=1+1 formula purpose") && !/(^|,)=1\+1/m.test(r.text));
    check('export excludes drafts', !r.text.includes('private draft') && !r.text.includes(draftId));
    check('export has the expected header', r.text.replace('\uFEFF', '').startsWith('reference,employee_id,employee_name,email,department,purpose,requested_amount'));
    r = await call('GET', '/api/reports/applications/export', { token: empAToken });
    check('employee cannot export (401 inactive token or 403)', [401, 403].includes(r.status));
    r = await call('GET', '/api/reports/applications/export', { token: tA });
    check('employee cannot export', r.status === 403);
    r = await call('GET', '/api/reports/applications/export?to=nope', { token: hr });
    check('export validates dates', r.status === 400);

    // ---------- application search ----------
    r = await call('GET', `/api/applications?search=${encodeURIComponent('Phasec Alpha')}`, { token: hr });
    check('search applications by employee name', r.status === 200 && r.json.data.some(a => a.id === app1) && !r.json.data.some(a => a.id === app2), r.text.slice(0, 200));
    r = await call('GET', `/api/applications?search=${app2.slice(0, 8)}`, { token: hr });
    check('search applications by reference (id prefix)', r.json?.data?.some(a => a.id === app2));
    r = await call('GET', `/api/applications?search=${encodeURIComponent('%')}`, { token: hr });
    check('application search escapes wildcards', r.status === 200 && r.json.data.length === 0);
    r = await call('GET', `/api/applications?search=${encodeURIComponent(eid('I1'))}&status=rejected`, { token: hr });
    check('search combines with status filter', r.json?.data?.length === 1 && r.json.data[0].id === app2);

    // ---------- audit ----------
    r = await call('GET', '/api/audit?limit=200', { token: hr });
    const acts = new Set((r.json?.data || []).map(e => e.action));
    check('audit has employee create/update/status/invite/import/export events',
      ['EMPLOYEE_CREATED', 'EMPLOYEE_UPDATED', 'EMPLOYEE_STATUS_CHANGED', 'EMPLOYEE_INVITED', 'EMPLOYEES_IMPORTED', 'INVITE_ACCEPTED', 'REPORT_EXPORTED'].every(a => acts.has(a)), [...acts].join());
    check('audit contains no invite tokens or password material', !/accept-invite|token|password/i.test(JSON.stringify((r.json?.data || []).map(e => e.detail))));
    r = await call('GET', '/api/employees/summary', { token: hr });
    check('headcount reflects new employees', r.json.total >= before.total + 5 && r.json.pending_invitations >= before.pending_invitations + 1);
  } catch (e) {
    console.error('UNEXPECTED ERROR (counted as failure):', e);
    results.push(false);
  } finally {
    // ---------- cleanup ----------
    const ids = (await db.query("select id from customers where email like $1", [`phasec-%-${stamp}@example.test`])).rows.map(x => x.id);
    if (ids.length) {
      await db.query('delete from password_reset_tokens where user_id = any($1)', [ids]);
      await db.query('delete from application_status_history where application_id in (select id from applications where customer_id = any($1))', [ids]);
      await db.query('delete from documents where customer_id = any($1)', [ids]);
      await db.query('delete from applications where customer_id = any($1)', [ids]);
      await db.query('delete from customers where id = any($1)', [ids]);
    }
    console.log(`cleanup: removed ${ids.length} test employees`);
    await db.end(); await db2.end();
    const failedN = results.filter(x => !x).length;
    console.log(`\n${results.length - failedN}/${results.length} passed`);
    process.exit(failedN ? 1 : 0);
  }
})().catch(e => { console.error('TEST RUNNER ERROR', e); process.exit(2); });
