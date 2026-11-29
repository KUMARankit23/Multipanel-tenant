// Integration suite: Company registration and provisioning: retry, activation after health check, secrets handling, DB-level isolation, suspension enforcement.
// Run through `npm test` (see tests/run-all.js and the README for prerequisites).
const root = require('path').resolve(__dirname, '..').replace(/\\/g, '/');
const HR_EMAIL = process.env.TEST_HR_EMAIL;
const HR_PASSWORD = process.env.TEST_HR_PASSWORD;
if (!HR_EMAIL || !HR_PASSWORD) { console.error('Set TEST_HR_EMAIL and TEST_HR_PASSWORD (a Corporate HR account of company 1).'); process.exit(2); }
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
require(root + '/control-api/node_modules/dotenv').config({ path: root + '/control-api/.env' });
const { Pool, Client } = require(root + '/control-api/node_modules/pg');
const { signAdminToken } = require(root + '/control-api/src/middleware/auth');
const ctrlPool = require(root + '/control-api/src/db/pool');

const CTRL = 'http://localhost:4000';
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + extra}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function call(base, method, url, { token, body } = {}) {
  const headers = {}; if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}

const children = [];
const created = []; // { id, key }
const stamp = Date.now();

(async () => {
  const admin = (await ctrlPool.query("select id,email,full_name from super_admins where status='active' limit 1")).rows[0];
  const sa = signAdminToken(admin);
  const supUrl = new URL(process.env.PG_SUPERUSER_URL);
  const sup = new Pool({ connectionString: supUrl.href });
  const companyApi = root + '/company-api';

  try {
    // ---------- validation ----------
    let r = await call(CTRL, 'POST', '/api/companies', { token: sa, body: { name: 'X', domain: 'bad domain', admin_email: 'nope' } });
    check('registration validates input', r.status === 400, JSON.stringify(r.json));
    r = await call(CTRL, 'POST', '/api/companies');
    check('registration requires Super Admin', r.status === 401, `status ${r.status}`);

    // ---------- register + provision ----------
    const domain = `phaseb-${stamp}.example.com`;
    r = await call(CTRL, 'POST', '/api/companies', { token: sa, body: { name: `PhaseB Test ${stamp}`, domain, admin_email: `hr-${stamp}@example.test` } });
    check('registration returns 201', r.status === 201, r.text.slice(0, 300));
    const d = r.json?.data; const c1 = d?.company; created.push({ id: c1?.id, key: c1?.company_key });
    check('company is NOT active before its API answers (status=provisioning, awaiting_api)',
      c1?.status === 'provisioning' && d?.provisioning?.status === 'awaiting_api', JSON.stringify(d?.provisioning));
    check('response tells the operator how to start the API', /start:company/.test(d?.provisioning?.next_action || ''), d?.provisioning?.next_action);
    check('one-time temporary password returned, must_change_password', !!d?.initial_admin?.temporary_password && d.initial_admin.must_change_password === true);
    check('response contains no DB/JWT secrets',
      !/jwt_secret|db_password|DATABASE_URL|postgres:\/\//i.test(r.text), 'secret-like field in response');
    const temp = d?.initial_admin?.temporary_password;
    check('temp password not echoed anywhere else in response', r.text.split(temp).length === 2);

    const row = (await ctrlPool.query('select * from companies where id=$1', [c1.id])).rows[0];
    check('control_db stores no DB password / JWT secret for the new company', row.db_password === null && row.jwt_secret === null);
    check('port allocated from COMPANY_API_PORT_START range', row.api_port >= 5005, row.api_port);

    const envPath = path.join(companyApi, row.env_file);
    check('env file written', fs.existsSync(envPath));
    const env = require(root + '/control-api/node_modules/dotenv').parse(fs.readFileSync(envPath));
    const otherSecrets = ['.env.company1', '.env.company2', '.env.company3', '.env.company4'].map(f =>
      require(root + '/control-api/node_modules/dotenv').parse(fs.readFileSync(path.join(companyApi, f))).JWT_SECRET);
    check('JWT secret is unique, >=64 chars, differs from every existing company',
      env.JWT_SECRET.length >= 64 && !otherSecrets.includes(env.JWT_SECRET));
    check('env file is git-ignored', (() => { try { execSync(`git check-ignore -q company-api/${row.env_file}`, { cwd: root }); return true; } catch { return false; } })());

    // database-level isolation
    const own = new Client({ connectionString: env.DATABASE_URL }); await own.connect();
    const tables = (await own.query("select table_name from information_schema.tables where table_schema='public'")).rows.map(x => x.table_name);
    check('company DB has baseline tables + tenant_state + migrations recorded',
      ['users', 'customers', 'applications', 'documents', 'audit_log', 'tenant_state'].every(t => tables.includes(t)));
    const mig = (await own.query('select name from schema_migrations order by name')).rows.map(x => x.name);
    check('baseline marks 001 applied; 002-005 applied on top', mig.join() === '001_align_schema_and_roles.sql,002_tenant_state.sql,003_employee_identity.sql,004_employee_portal.sql,005_loan_lifecycle.sql', mig.join());
    await own.query("insert into audit_log (company_id, action) values ('t','t')");
    let blocked = false; try { await own.query('delete from audit_log'); } catch { blocked = true; }
    check('new DB audit_log is append-only', blocked);
    await own.end();

    const crossUrl = new URL(env.DATABASE_URL); crossUrl.pathname = '/co1_db';
    const cross = new Client({ connectionString: crossUrl.href });
    let crossDenied = false;
    try { await cross.connect(); await cross.query('select 1 from users limit 1'); } catch { crossDenied = true; }
    await cross.end().catch(() => {});
    check('new company role cannot read co1_db', crossDenied);
    const co1env = require(root + '/control-api/node_modules/dotenv').parse(fs.readFileSync(path.join(companyApi, '.env.company1')));
    const rev = new URL(co1env.DATABASE_URL); rev.pathname = '/' + row.db_name;
    const rc = new Client({ connectionString: rev.href }); let revDenied = false;
    try { await rc.connect(); } catch { revDenied = true; } await rc.end().catch(() => {});
    check("co1's role cannot connect to the new company DB", revDenied);

    // ---------- start the API, then verify -> active ----------
    // minimal env, like a real shell launch (the test process itself carries control-api variables)
    const childEnv = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP };
    const child = spawn('node', ['src/start-company.js', row.env_file], { cwd: companyApi, stdio: 'ignore', env: childEnv });
    children.push(child);
    for (let i = 0; i < 20; i++) { try { const h = await fetch(`${row.api_url}/health`); if (h.ok) break; } catch {} await sleep(500); }
    r = await call(CTRL, 'POST', `/api/companies/${c1.id}/provision`, { token: sa });
    check('re-verification after API start -> complete + active',
      r.status === 200 && r.json?.data?.company?.status === 'active' && r.json?.data?.provisioning?.status === 'complete', r.text.slice(0, 300));
    check('retry does not re-issue the admin password', r.json?.data?.initial_admin === null);
    r = await call(CTRL, 'GET', `/api/companies/${c1.id}/health`, { token: sa });
    check('health endpoint reports ok', r.json?.data?.ok === true, r.text);

    // ---------- the new company API actually works ----------
    const API = row.api_url;
    r = await call(API, 'POST', '/api/auth/login', { body: { email: `hr-${stamp}@example.test`, password: temp, user_type: 'staff' } });
    check('initial HR logs in with temporary password; must_change_password=true', r.status === 200 && r.json?.must_change_password === true, r.text.slice(0, 200));
    const hrTok = r.json?.token;
    r = await call(API, 'POST', '/api/auth/change-password', { token: hrTok, body: { current_password: 'wrong-wrong1', new_password: 'Brand-new-pw1' } });
    check('change-password rejects wrong current password', r.status === 401);
    r = await call(API, 'POST', '/api/auth/change-password', { token: hrTok, body: { current_password: temp, new_password: 'short' } });
    check('change-password enforces strength', r.status === 400);
    r = await call(API, 'POST', '/api/auth/change-password', { token: hrTok, body: { current_password: temp, new_password: 'Brand-new-pw1' } });
    check('change-password succeeds', r.status === 200, r.text);
    r = await call(API, 'POST', '/api/auth/login', { body: { email: `hr-${stamp}@example.test`, password: temp, user_type: 'staff' } });
    check('old temporary password no longer works', r.status === 401);
    r = await call(API, 'POST', '/api/auth/login', { body: { email: `hr-${stamp}@example.test`, password: 'Brand-new-pw1', user_type: 'staff' } });
    check('new password works and flag cleared', r.status === 200 && r.json?.must_change_password === false);
    const hr2 = r.json?.token;
    r = await call('http://localhost:5001', 'GET', '/api/applications', { token: hr2 });
    check("new company's HR token rejected by company 1", r.status === 401);
    const c1login = await call('http://localhost:5001', 'POST', '/api/auth/login', { body: { email: HR_EMAIL, password: HR_PASSWORD, user_type: 'staff' } });
    r = await call(API, 'GET', '/api/applications', { token: c1login.json?.token });
    check("company 1's HR token rejected by the new company", r.status === 401);
    r = await call(API, 'GET', '/api/applications', { token: hr2 });
    check('new company starts empty and usable', r.status === 200 && r.json?.total === 0, r.text.slice(0, 200));

    // ---------- suspension is enforced in the company ----------
    r = await call(CTRL, 'POST', `/api/companies/${c1.id}/suspend`, { token: sa });
    check('suspend -> enforced=true', r.status === 200 && r.json?.data?.enforced === true, r.text.slice(0, 200));
    await sleep(5500);
    r = await call(API, 'GET', '/api/applications', { token: hr2 });
    check('suspended company API blocks requests (423)', r.status === 423 && r.json?.code === 'COMPANY_SUSPENDED', `${r.status} ${r.text.slice(0, 120)}`);
    r = await call(API, 'POST', '/api/auth/login', { body: { email: `hr-${stamp}@example.test`, password: 'Brand-new-pw1', user_type: 'staff' } });
    check('suspended company blocks login too', r.status === 423);
    r = await call(CTRL, 'POST', `/api/companies/${c1.id}/suspend`, { token: sa });
    check('cannot suspend twice (409)', r.status === 409);
    r = await call(CTRL, 'POST', `/api/companies/${c1.id}/resume`, { token: sa });
    check('resume -> enforced', r.status === 200 && r.json?.data?.enforced === true);
    await sleep(5500);
    r = await call(API, 'GET', '/api/applications', { token: hr2 });
    check('resumed company works again, data intact', r.status === 200);
    const co1still = await call('http://localhost:5001', 'GET', '/api/applications', { token: c1login.json?.token });
    check('suspending one company never affects another', co1still.status === 200);

    // ---------- admin reset ----------
    r = await call(CTRL, 'POST', `/api/companies/${c1.id}/admin/reset`, { token: sa });
    const temp2 = r.json?.data?.initial_admin?.temporary_password;
    check('admin reset issues a new one-time password', r.status === 200 && !!temp2 && temp2 !== temp);
    r = await call(API, 'POST', '/api/auth/login', { body: { email: `hr-${stamp}@example.test`, password: temp2, user_type: 'staff' } });
    check('reset password works and forces change', r.status === 200 && r.json?.must_change_password === true);

    // ---------- failure + retry + concurrency ----------
    const key2 = `company_dead${String(stamp).slice(-4)}`;
    const dom2 = `phaseb-retry-${stamp}.example.com`;
    const ins = await ctrlPool.query(
      `insert into companies (name,domain,db_name,db_user,admin_email,created_by,status,company_key,env_file,provisioning_status)
       values ($1,$2,$3,$4,$5,$6,'provisioning',$7,$8,'pending') returning id`,
      [`PhaseB Retry ${stamp}`, dom2, `${key2}_db`, `${key2}_user`, `hr2-${stamp}@example.test`, admin.id, key2, `phasebtmp/.env.${key2}`]);
    const id2 = ins.rows[0].id; created.push({ id: id2, key: key2 });
    const [p1, p2] = await Promise.all([
      call(CTRL, 'POST', `/api/companies/${id2}/provision`, { token: sa }),
      call(CTRL, 'POST', `/api/companies/${id2}/provision`, { token: sa })]);
    const codes = [p1.status, p2.status].sort().join();
    check('concurrent provisioning: one runs, the other gets 409', codes === '200,409', codes + ' ' + p1.text.slice(0, 100));
    const failed = (await ctrlPool.query('select status, provisioning_status, provisioning_step, provisioning_error, provisioning_attempts from companies where id=$1', [id2])).rows[0];
    check('config failure leaves company recoverable: status provisioning, provisioning_status failed',
      failed.status === 'provisioning' && failed.provisioning_status === 'failed', JSON.stringify(failed));
    check('failure records the last completed step (schema/admin done)', ['schema', 'admin'].includes(failed.provisioning_step), failed.provisioning_step);
    check('error text has no filesystem paths or credentials', !/Users|Downloads|postgres:\/\/|password/i.test(failed.provisioning_error || ''), failed.provisioning_error);
    const dbExists = (await sup.query('select 1 from pg_database where datname=$1', [`${key2}_db`])).rowCount;
    check('database from the failed run exists (not rolled back, so retry can reuse it)', dbExists === 1);
    fs.mkdirSync(path.join(companyApi, 'phasebtmp'), { recursive: true });
    r = await call(CTRL, 'POST', `/api/companies/${id2}/provision`, { token: sa });
    check('retry resumes and succeeds -> awaiting_api, admin password issued once',
      r.status === 200 && r.json?.data?.provisioning?.status === 'awaiting_api' && !!r.json?.data?.initial_admin?.temporary_password, r.text.slice(0, 250));
    const attempts = (await ctrlPool.query('select provisioning_attempts a from companies where id=$1', [id2])).rows[0].a;
    check('attempts counter incremented', attempts === 2, attempts);
    r = await call(CTRL, 'POST', `/api/companies/${id2}/suspend`, { token: sa });
    check('a company that is not active cannot be suspended', r.status === 409);

    // legacy rows are not touched by provisioning
    const legacy = (await ctrlPool.query("select id from companies where provisioning_status='legacy' limit 1")).rows[0];
    if (legacy) { r = await call(CTRL, 'POST', `/api/companies/${legacy.id}/provision`, { token: sa }); check('legacy record refuses provisioning (409)', r.status === 409 && r.json?.code === 'LEGACY_COMPANY'); }

    // ---------- listing + audit ----------
    r = await call(CTRL, 'GET', '/api/companies', { token: sa });
    check('company list never exposes secrets', r.status === 200 && !/jwt_secret|db_password|db_user|temporary_password/i.test(r.text));
    r = await call(CTRL, 'GET', '/api/audit?limit=200', { token: sa });
    const actions = new Set((r.json?.data || []).map(e => e.action));
    check('control audit has registration/credentials/failure/activation/suspension events',
      ['COMPANY_REGISTERED', 'COMPANY_ADMIN_CREDENTIALS_ISSUED', 'COMPANY_PROVISIONING_FAILED', 'COMPANY_ACTIVATED', 'COMPANY_SUSPENDED', 'COMPANY_RESUMED'].every(a => actions.has(a)),
      [...actions].join());
    check('audit never contains the temporary password', !r.text.includes(temp) && !r.text.includes(temp2));
  } finally {
    // ---------- cleanup ----------
    children.forEach(c => { try { c.kill(); } catch {} });
    await sleep(500);
    for (const { id, key } of created) {
      if (!key) continue;
      await sup.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname=$1`, [`${key}_db`]).catch(() => {});
      await sup.query(`drop database if exists "${key}_db"`).catch(e => console.log('cleanup db', e.message));
      await sup.query(`drop role if exists "${key}_user"`).catch(e => console.log('cleanup role', e.message));
      fs.rmSync(path.join(root, 'company-api', `.env.${key}`), { force: true });
      fs.rmSync(path.join(root, 'company-api', 'uploads', key), { recursive: true, force: true });
    }
    fs.rmSync(path.join(root, 'company-api', 'phasebtmp'), { recursive: true, force: true });
    // Remove only the audit rows this test created for its own throwaway companies (FK requires it).
    const ids = created.map(x => x.id).filter(Boolean);
    if (ids.length) await ctrlPool.query('delete from control_audit_log where target_company_id = any($1)', [ids]).catch(e => console.log('audit cleanup', e.message));
    let removed = 0;
    for (const id of ids) {
      try { await ctrlPool.query('delete from companies where id=$1', [id]); removed++; } catch (e) { console.log('control row kept (referenced by audit):', e.code); }
    }
    console.log(`cleanup: ${removed}/${ids.length} test company rows deleted`);
    await sup.end(); await ctrlPool.end();
    const failedN = results.filter(x => !x).length;
    console.log(`\n${results.length - failedN}/${results.length} passed`);
    process.exit(failedN ? 1 : 0);
  }
})().catch(e => { console.error('TEST RUNNER ERROR', e); process.exit(2); });
