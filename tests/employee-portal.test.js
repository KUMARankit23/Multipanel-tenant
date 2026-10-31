// Integration suite: Employment verification, profile, submission rules, reference numbers, notifications, approved terms, password reset.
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
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + String(extra).slice(0, 500)}`); };

async function call(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form; else if (body !== undefined && method !== 'GET') { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(C1 + url, { method, headers, body: payload });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
const upload = (token, appId, type, name = 'doc.pdf') => {
  const f = new FormData(); if (type !== undefined) f.append('document_type', type); f.append('file', PDF(), name);
  return call('POST', `/api/documents/${appId}`, { token, form: f });
};
const tokenOf = (p) => p.split('#token=')[1];

const stamp = Date.now();
const em = (n) => `phased-${n}-${stamp}@example.test`;
const PW = 'Passw0rd-phased1';

(async () => {
  const env = dotenv.parse(fs.readFileSync(root + '/company-api/.env.company1'));
  const db = new Pool({ connectionString: env.DATABASE_URL });
  const db2 = new Pool({ connectionString: dotenv.parse(fs.readFileSync(root + '/company-api/.env.company2')).DATABASE_URL });
  const uploadDir = require('path').resolve(root + '/company-api', env.UPLOAD_DIR || './uploads');
  try {
    let r = await call('POST', '/api/auth/login', { body: { email: HR_EMAIL, password: HR_PASSWORD, user_type: 'staff' } });
    const hr = r.json?.token;

    // ---------- registration, verification ----------
    r = await call('POST', '/api/auth/register', { body: { email: em('e'), password: PW, full_name: 'Phased Emp' } });
    const te = r.json?.token; const eId = r.json?.user?.id;
    r = await call('POST', '/api/auth/register', { body: { email: em('o'), password: PW, full_name: 'Phased Other' } });
    const to = r.json?.token;

    r = await call('GET', '/api/employees?verification=pending&limit=100', { token: hr });
    check('self-registered employee starts unverified (HR can filter pending)', r.json?.data?.some(e => e.id === eId && e.employment_verified_at === null), r.text.slice(0, 200));
    r = await call('GET', '/api/employees/summary', { token: hr });
    check('summary counts pending verification', r.json?.pending_verification >= 2, r.text);

    r = await call('POST', '/api/applications', { token: te, body: { loan_amount: 40000, loan_purpose: 'Medical expenses' } });
    const app1 = r.json?.id;
    check('unverified employee can still start a draft', r.status === 201 && /^LN-\d{4}-\d{5}$/.test(r.json?.reference || ''), r.text);
    const ref1 = r.json?.reference;
    r = await call('POST', `/api/applications/${app1}/submit`, { token: te });
    check('unverified employee cannot submit (403 EMPLOYMENT_NOT_VERIFIED)', r.status === 403 && r.json?.code === 'EMPLOYMENT_NOT_VERIFIED', r.text);

    r = await call('POST', `/api/employees/${eId}/verify-employment`, { token: te });
    check('employee cannot verify themselves (403)', r.status === 403);
    r = await call('POST', `/api/employees/${eId}/verify-employment`, { token: hr });
    check('HR verifies employment', r.status === 200 && !!r.json?.employment_verified_at, r.text);
    const firstStamp = r.json?.employment_verified_at;
    r = await call('POST', `/api/employees/${eId}/verify-employment`, { token: hr });
    check('verification is idempotent (timestamp unchanged)', r.status === 200 && r.json?.employment_verified_at === firstStamp);
    r = await call('POST', `/api/employees/00000000-0000-0000-0000-000000000000/verify-employment`, { token: hr });
    check('verify unknown employee -> 404', r.status === 404);
    const other = (await db2.query('select id from customers limit 1')).rows[0];
    r = await call('POST', `/api/employees/${other.id}/verify-employment`, { token: hr });
    check("HR cannot verify another company's employee (404)", r.status === 404);

    // ---------- submission completeness ----------
    r = await call('POST', `/api/applications/${app1}/submit`, { token: te });
    const fields = (r.json?.problems || []).map(p => p.field);
    check('incomplete application -> 422 listing every missing item',
      r.status === 422 && r.json?.code === 'INCOMPLETE' &&
      ['phone', 'address', 'date_of_birth', 'pan_number', 'loan_tenure_months', 'monthly_income_declared', 'declaration', 'documents.salary_slip', 'documents.identity_proof'].every(f => fields.includes(f)), fields.join());

    // profile
    r = await call('PATCH', '/api/profile', { token: te, body: { pan_number: 'bad', phone: 'x', date_of_birth: '2015-01-01' } });
    check('profile validation: bad PAN, phone and under-age DOB rejected', r.status === 400 && /pan_number/.test(r.json?.error) && /phone/.test(r.json.error) && /date_of_birth/.test(r.json.error), r.text);
    r = await call('PATCH', '/api/profile', { token: te, body: { employee_id: 'HACK', monthly_salary: 9999999, department: 'X' } });
    check('employment fields are not employee-editable (nothing editable -> 400)', r.status === 400);
    r = await call('PATCH', '/api/profile', { token: te, body: { phone: '+91 90000 00000', address: '1 Test Street, Mumbai', date_of_birth: '1990-05-20', pan_number: 'abcde1234f' } });
    check('profile update works; PAN upper-cased', r.status === 200 && r.json?.pan_number === 'ABCDE1234F' && r.json?.company?.name, r.text);
    r = await call('PATCH', '/api/profile', { token: hr, body: { phone: '+91 90000 00000' } });
    check('HR cannot use the employee profile update (403)', r.status === 403);
    r = await call('GET', '/api/profile', { token: hr });
    check('HR GET /profile returns role + company', r.status === 200 && r.json?.role === 'corporate_hr' && !!r.json?.company?.id);

    // documents
    r = await upload(te, app1, 'passport_photo');
    check('invalid document_type rejected', r.status === 400);
    r = await upload(te, app1, 'salary_slip', 'slip.pdf');
    check('typed upload works', r.status === 201 && r.json?.document_type === 'salary_slip', r.text);
    const slipId = r.json?.id;
    r = await call('DELETE', `/api/documents/${app1}/${slipId}`, { token: to });
    check("another employee cannot delete my document (404)", r.status === 404);
    r = await call('DELETE', `/api/documents/${app1}/${slipId}`, { token: hr });
    check('HR cannot delete employee documents (403)', r.status === 403);
    r = await call('DELETE', `/api/documents/${app1}/${slipId}`, { token: te });
    check('employee removes own document while editable', r.status === 200);
    const gone = await db.query('select count(*) c from documents where id=$1', [slipId]);
    check('document row removed', gone.rows[0].c === '0');
    await upload(te, app1, 'salary_slip', 'slip.pdf');
    await upload(te, app1, 'identity_proof', 'id.pdf');

    r = await call('PUT', `/api/applications/${app1}`, { token: te, body: { loan_tenure_months: 12, monthly_income_declared: 60000, existing_monthly_obligations: 5000 } });
    r = await call('POST', `/api/applications/${app1}/submit`, { token: te });
    check('declaration still missing -> only that problem remains',
      r.status === 422 && r.json.problems.length === 1 && r.json.problems[0].field === 'declaration', r.text);
    r = await call('PUT', `/api/applications/${app1}`, { token: te, body: { accept_declaration: true } });
    r = await call('PUT', `/api/applications/${app1}`, { token: te, body: { accept_declaration: false } });
    r = await call('POST', `/api/applications/${app1}/submit`, { token: te });
    check('withdrawing the declaration blocks submission again', r.status === 422);
    r = await call('PUT', `/api/applications/${app1}`, { token: te, body: { monthly_income_declared: -1 } });
    check('negative income rejected', r.status === 400);
    await call('PUT', `/api/applications/${app1}`, { token: te, body: { accept_declaration: true } });

    r = await call('POST', `/api/applications/${app1}/submit`, { token: te });
    check('complete application submits and returns its reference', r.status === 200 && r.json?.reference === ref1 && r.json?.status === 'submitted', r.text);
    const row = (await db.query('select submitted_at, declaration_accepted_at from applications where id=$1', [app1])).rows[0];
    check('submitted_at and declaration timestamp recorded', !!row.submitted_at && !!row.declaration_accepted_at);
    r = await call('DELETE', `/api/documents/${app1}/${slipId}`, { token: te });
    r = await call('GET', `/api/applications/${app1}`, { token: te });
    const docId = r.json?.documents?.[0]?.id;
    r = await call('DELETE', `/api/documents/${app1}/${docId}`, { token: te });
    check('documents cannot be removed after submission (409)', r.status === 409, r.text);

    // reference numbers
    r = await call('GET', `/api/applications?search=${ref1}`, { token: hr });
    check('HR finds the application by reference', r.json?.data?.length === 1 && r.json.data[0].id === app1 && r.json.data[0].reference === ref1, r.text.slice(0, 200));
    r = await call('POST', '/api/applications', { token: te, body: { loan_amount: 10000, loan_purpose: 'Second loan' } });
    check('references are unique and increasing', r.json?.reference > ref1, `${ref1} ${r.json?.reference}`);
    const app2 = r.json?.id;
    const dupRefs = await db2.query('select count(*) - count(distinct reference) d, count(*) filter (where reference is null) n from applications');
    check('migrated company 2 applications all have unique references', dupRefs.rows[0].d === '0' && dupRefs.rows[0].n === '0', JSON.stringify(dupRefs.rows[0]));

    // ---------- notifications ----------
    r = await call('GET', '/api/notifications', { token: te });
    const types = (r.json?.data || []).map(n => n.type);
    check('employee has verification + submission notifications', types.includes('employment_verified') && types.includes('application_submitted') && r.json.unread >= 2, types.join());
    check('submission notification names the reference', r.json.data.some(n => n.type === 'application_submitted' && n.title.includes(ref1)));
    const n1 = r.json.data[0];
    r = await call('POST', `/api/notifications/${n1.id}/read`, { token: to });
    check("another employee cannot mark my notification (404)", r.status === 404);
    r = await call('GET', '/api/notifications', { token: to });
    check("another employee never sees my notifications", !r.json.data.some(n => n.id === n1.id));
    r = await call('GET', '/api/notifications', { token: hr });
    check('HR has no employee notification inbox (403)', r.status === 403);
    r = await call('POST', `/api/notifications/${n1.id}/read`, { token: te });
    const unreadBefore = (await call('GET', '/api/notifications', { token: te })).json.unread;
    check('mark one read', r.status === 200 && unreadBefore >= 1);

    // ---------- HR decisions with terms ----------
    await call('POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'more_info', note: 'Please attach the latest bank statement' } });
    r = await call('GET', '/api/notifications?unread=true', { token: te });
    check('info request notifies the employee with the reason', r.json?.data?.some(n => n.type === 'application_more_info' && /bank statement/.test(n.body || '')), r.text.slice(0, 300));
    r = await call('GET', '/api/profile/overview', { token: te });
    check('overview lists the info-request and the draft as next actions',
      r.status === 200 && r.json.actions.some(a => a.type === 'more_info') && r.json.actions.some(a => a.type === 'draft'), JSON.stringify(r.json?.actions));
    check('overview reports verification, company and counts from real data',
      r.json.employment.verified === true && !!r.json.company.name && r.json.applications.total === 2 && r.json.next_repayment === null && r.json.profile_missing.length === 0, JSON.stringify(r.json).slice(0, 300));
    check('overview never invents eligibility/offers', !('eligibility' in r.json) && !('offers' in r.json) && !('products' in r.json));
    r = await call('GET', '/api/profile/overview', { token: hr });
    check('HR cannot use the employee overview (403)', r.status === 403);

    await upload(te, app1, 'bank_statement', 'bank.pdf');
    r = await call('POST', `/api/applications/${app1}/submit`, { token: te });
    check('employee resubmits after info request', r.status === 200);
    await call('POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'review' } });
    r = await call('POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'approve', approved_amount: 50000 } });
    check('approved amount cannot exceed requested', r.status === 400, r.text);
    r = await call('POST', `/api/applications/${app1}/decision`, { token: hr, body: { action: 'approve', approved_amount: 35000, interest_rate: 12.5, note: 'Approved with a reduced amount' } });
    check('HR approves recording approved amount and rate', r.status === 200, r.text);
    r = await call('GET', `/api/applications/${app1}`, { token: te });
    check('requested and approved terms are distinct', Number(r.json?.loan_amount) === 40000 && Number(r.json?.approved_amount) === 35000 && Number(r.json?.interest_rate) === 12.5, `${r.json?.loan_amount} ${r.json?.approved_amount}`);
    check('employee sees the HR decision note and a full history', r.json.decision_note === 'Approved with a reduced amount' && r.json.history.map(h => h.to_status).join() === 'draft,submitted,more_information_required,submitted,under_review,approved', r.json.history.map(h => h.to_status).join());
    check('detail includes typed documents and an empty repayments list', r.json.documents.every(d => d.document_type) && Array.isArray(r.json.repayments) && r.json.repayments.length === 0);
    r = await call('GET', '/api/notifications', { token: te });
    check('approval notification carries the note', r.json.data.some(n => n.type === 'application_approved' && /Approved with a reduced amount/.test(n.body || '') && /35,000/.test(n.body || '')));
    r = await call('GET', '/api/profile/overview', { token: te });
    check('overview lists the approved loan with approved terms', r.json.approved_loans.length === 1 && Number(r.json.approved_loans[0].approved_amount) === 35000);

    // repayment plumbing: only real rows are shown
    await db.query("insert into repayment_installments (company_id, application_id, installment_number, due_date, principal_amount, interest_amount, total_amount) values ('company_1',$1,1,current_date + 30,1000,50,1050)", [app1]);
    r = await call('GET', `/api/applications/${app1}`, { token: te });
    check('a real repayment row appears on the application detail', r.json?.repayments?.length === 1 && Number(r.json.repayments[0].total_amount) === 1050);
    r = await call('GET', '/api/profile/overview', { token: te });
    check('overview shows no next repayment for a loan that has not been disbursed', r.json?.next_repayment === null);
    await db.query('delete from repayment_installments where application_id=$1', [app1]);

    // reject path notification
    r = await call('POST', '/api/applications', { token: te, body: { loan_amount: 5000, loan_purpose: 'Small loan' } });
    // (draft only; rejection needs submission — covered by earlier suites)

    // ---------- HR-created employees are verified ----------
    r = await call('POST', '/api/employees', { token: hr, body: { employee_id: `PD${stamp}`, full_name: 'Phased Created', email: em('c') } });
    check('HR-created employee is verified at creation', r.status === 201 && !!r.json?.employee?.employment_verified_at, r.text);
    const createdId = r.json?.employee?.id; const createdInvite = tokenOf(r.json.invite.path);

    // ---------- password reset ----------
    r = await call('POST', `/api/employees/${createdId}/reset-password`, { token: hr });
    check('cannot reset the password of an employee who has not activated (409)', r.status === 409);
    r = await call('POST', `/api/employees/${eId}/reset-password`, { token: te });
    check('employee cannot issue resets (403)', r.status === 403);
    r = await call('POST', `/api/employees/${eId}/reset-password`, { token: hr });
    check('HR issues a reset link for an active employee', r.status === 200 && /^\/reset-password#token=/.test(r.json?.reset?.path || ''), r.text);
    const resetTok = tokenOf(r.json.reset.path);
    const stored = await db.query("select token_hash, expires_at from password_reset_tokens where user_id=$1 and user_type='reset' and used_at is null", [eId]);
    check('reset token stored hashed with a ~24h expiry', stored.rows.length === 1 && stored.rows[0].token_hash !== resetTok && stored.rows[0].expires_at - Date.now() < 25 * 3600 * 1000 && stored.rows[0].expires_at - Date.now() > 20 * 3600 * 1000);
    r = await call('POST', '/api/auth/reset-password', { body: { token: resetTok, password: 'short' } });
    check('reset with a weak password is refused', r.status === 400);
    r = await call('POST', '/api/auth/reset-password', { body: { token: 'x'.repeat(40), password: 'New-passw0rd-1' } });
    check('unknown reset token refused', r.status === 400 && r.json?.code === 'INVALID_RESET');
    r = await call('POST', '/api/auth/reset-password', { body: { token: tokenOf((await call('POST', `/api/employees/${eId}/reset-password`, { token: hr })).json.reset.path), password: 'New-passw0rd-1' } });
    check('reset with a fresh link succeeds (and revokes the older link)', r.status === 200, r.text);
    r = await call('POST', '/api/auth/reset-password', { body: { token: resetTok, password: 'Other-passw0rd-2' } });
    check('older/used reset link no longer works', r.status === 400);
    r = await call('POST', '/api/auth/login', { body: { email: em('e'), password: PW } });
    check('old password stops working', r.status === 401);
    r = await call('POST', '/api/auth/login', { body: { email: em('e'), password: 'New-passw0rd-1' } });
    check('new password works', r.status === 200);
    const tok2 = tokenOf((await call('POST', `/api/employees/${eId}/reset-password`, { token: hr })).json.reset.path);
    await db.query("update password_reset_tokens set expires_at = now() - interval '1 minute' where user_id=$1 and user_type='reset' and used_at is null", [eId]);
    r = await call('POST', '/api/auth/reset-password', { body: { token: tok2, password: 'Another-passw0rd-3' } });
    check('expired reset link refused', r.status === 400);
    r = await call('POST', '/api/auth/reset-password', { body: { token: createdInvite, password: 'Another-passw0rd-3' } });
    check('an invite link cannot be used as a reset link', r.status === 400);

    // ---------- audit ----------
    r = await call('GET', '/api/audit?limit=200', { token: hr });
    const acts = new Set((r.json?.data || []).map(e => e.action));
    check('audit has profile/verification/document-delete/reset events',
      ['PROFILE_UPDATED', 'EMPLOYMENT_VERIFIED', 'DOCUMENT_DELETED', 'EMPLOYEE_PASSWORD_RESET_ISSUED', 'PASSWORD_RESET_COMPLETED'].every(a => acts.has(a)), [...acts].join());
    check('audit holds no reset tokens or PAN values', !/reset-password|ABCDE1234F|token/i.test(JSON.stringify((r.json?.data || []).map(e => e.detail))));
  } catch (e) {
    console.error('UNEXPECTED ERROR (counted as failure):', e);
    results.push(false);
  } finally {
    const ids = (await db.query("select id from customers where email like $1", [`phased-%-${stamp}@example.test`])).rows.map(x => x.id);
    if (ids.length) {
      const files = (await db.query('select stored_name from documents where customer_id = any($1)', [ids])).rows;
      files.forEach(f => fs.rmSync(require('path').join(uploadDir, f.stored_name), { force: true }));
      await db.query('delete from notifications where customer_id = any($1)', [ids]);
      await db.query('delete from password_reset_tokens where user_id = any($1)', [ids]);
      await db.query('delete from repayment_installments where application_id in (select id from applications where customer_id = any($1))', [ids]);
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
})();
