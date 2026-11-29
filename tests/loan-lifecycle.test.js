// Integration suite: the complete loan journey - company loan policy, application, review, approval with terms,
// offer acceptance, disbursement confirmation, generated repayment schedule, installment recording, overdue handling,
// completion - and every side path (withdraw, decline, cancel, discard) with the guards on each step.
// Run through `npm test` (see tests/run-all.js and the README for prerequisites).
const root = require('path').resolve(__dirname, '..').replace(/\\/g, '/');
const HR_EMAIL = process.env.TEST_HR_EMAIL;
const HR_PASSWORD = process.env.TEST_HR_PASSWORD;
if (!HR_EMAIL || !HR_PASSWORD) { console.error('Set TEST_HR_EMAIL and TEST_HR_PASSWORD (a Corporate HR account of company 1).'); process.exit(2); }
const { Pool } = require(root + '/company-api/node_modules/pg');
const dotenv = require(root + '/company-api/node_modules/dotenv');
const fs = require('fs');
const path = require('path');

const C1 = 'http://localhost:5001';
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + String(extra).slice(0, 500)}`); };

async function call(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form; else if (body !== undefined && method !== 'GET' && method !== 'DELETE') { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(C1 + url, { method, headers, body: payload });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
const tokenOf = (p) => p.split('#token=')[1];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cents = (n) => Math.round(Number(n) * 100);

const stamp = Date.now();
const em = (n) => `lifecycle-${n}-${stamp}@example.test`;
const PW = 'Passw0rd-lifecycle1';

(async () => {
  const env = dotenv.parse(fs.readFileSync(root + '/company-api/.env.company1', 'utf8'));
  const db = new Pool({ connectionString: env.DATABASE_URL });
  const db2 = new Pool({ connectionString: dotenv.parse(fs.readFileSync(root + '/company-api/.env.company2', 'utf8')).DATABASE_URL });
  const uploadDir = path.resolve(root + '/company-api', env.UPLOAD_DIR || './uploads');
  const sql = async (q, p) => (await db.query(q, p)).rows;
  const originalPolicy = (await sql('select min_amount, max_amount, max_tenure_months, salary_multiple, max_emi_income_percent from loan_policy'))[0];
  let hr;

  // helpers that build employees and applications
  async function newEmployee(tag, { salary = 40000 } = {}) {
    let r = await call('POST', '/api/employees', { token: hr, body: { employee_id: `LC${stamp}-${tag}`, full_name: `Lifecycle ${tag}`, email: em(tag), ...(salary ? { monthly_salary: salary } : {}) } });
    if (r.status !== 201) throw new Error('create employee failed: ' + r.text);
    const id = r.json.employee.id;
    r = await call('POST', '/api/auth/accept-invite', { body: { token: tokenOf(r.json.invite.path), password: PW } });
    const token = r.json.token;
    await call('PATCH', '/api/profile', { token, body: { phone: '+91 90000 00000', address: '1 Test Street, Mumbai', date_of_birth: '1990-05-20', pan_number: 'ABCDE1234F' } });
    return { id, token };
  }
  async function completeDraft(token, body) {
    const a = await call('POST', '/api/applications', { token, body: { loan_purpose: 'Lifecycle test', loan_tenure_months: 12, ...body } });
    if (a.status !== 201) throw new Error('draft failed: ' + a.text);
    await call('PUT', `/api/applications/${a.json.id}`, { token, body: { monthly_income_declared: 60000, existing_monthly_obligations: 5000, accept_declaration: true } });
    for (const t of ['salary_slip', 'identity_proof']) { const f = new FormData(); f.append('document_type', t); f.append('file', PDF(), `${t}.pdf`); await call('POST', `/api/documents/${a.json.id}`, { token, form: f }); }
    return a.json;
  }
  const submitted = async (token, body) => { const a = await completeDraft(token, body); const s = await call('POST', `/api/applications/${a.id}/submit`, { token }); if (s.status !== 200) throw new Error('submit failed: ' + s.text); return a; };
  const decide = (id, body) => call('POST', `/api/applications/${id}/decision`, { token: hr, body });
  const approve = async (id, terms = { approved_amount: 50000, interest_rate: 12 }) => { await decide(id, { action: 'review' }); return decide(id, { action: 'approve', ...terms }); };
  const notifTypes = async (token) => (await call('GET', '/api/notifications?limit=100', { token })).json.data.map((n) => n.type);

  try {
    let r = await call('POST', '/api/auth/login', { body: { email: HR_EMAIL, password: HR_PASSWORD, user_type: 'staff' } });
    hr = r.json?.token;
    check('HR login', !!hr, r.text);

    // ============================================================ loan policy
    r = await call('PUT', '/api/policy', { token: hr, body: { min_amount: 9000, max_amount: 5000 } });
    check('policy: min above max rejected', r.status === 400, r.text);
    r = await call('PUT', '/api/policy', { token: hr, body: { salary_multiple: -2 } });
    check('policy: negative value rejected', r.status === 400);
    r = await call('PUT', '/api/policy', { token: hr, body: { min_amount: 5000, max_amount: 200000, max_tenure_months: 36, salary_multiple: 4, max_emi_income_percent: 50 } });
    check('HR sets the company loan policy', r.status === 200 && Number(r.json?.max_amount) === 200000 && r.json?.configured === true, r.text);

    const emp = await newEmployee('main', { salary: 40000 });
    const other = await newEmployee('other');
    const nosal = await newEmployee('nosalary', { salary: null });

    r = await call('PUT', '/api/policy', { token: emp.token, body: { max_amount: 1 } });
    check('employee cannot change the policy (403)', r.status === 403);
    r = await call('GET', '/api/policy', { token: emp.token });
    check('employee can read the policy', r.status === 200 && Number(r.json.min_amount) === 5000);
    r = await call('GET', '/api/policy/eligibility', { token: emp.token });
    check('eligibility = min(max amount, 4 x salary) = 1,60,000', r.status === 200 && r.json.max_eligible_amount === 160000 && r.json.monthly_salary_on_record === 40000, r.text);
    r = await call('GET', '/api/policy/eligibility', { token: nosal.token });
    check('eligibility says so when salary is not on record (no invented figure)', r.json?.salary_missing === true && r.json.max_eligible_amount === null, r.text);
    r = await call('GET', '/api/policy/eligibility', { token: hr });
    check('HR has no personal eligibility (403)', r.status === 403);

    for (const [label, body, expect] of [
      ['above the salary-multiple cap', { loan_amount: 170000 }, /maximum eligible amount is ₹1,60,000/],
      ['below the minimum', { loan_amount: 3000 }, /minimum loan amount is ₹5,000/],
      ['tenure above the policy', { loan_amount: 100000, loan_tenure_months: 48 }, /maximum tenure is 36/]]) {
      const a = await completeDraft(emp.token, body);
      r = await call('POST', `/api/applications/${a.id}/submit`, { token: emp.token });
      check(`policy blocks submission: ${label}`, r.status === 422 && r.json.problems.some((p) => expect.test(p.message)), r.text);
      await call('DELETE', `/api/applications/${a.id}`, { token: emp.token });
    }
    const na = await completeDraft(nosal.token, { loan_amount: 20000 });
    r = await call('POST', `/api/applications/${na.id}/submit`, { token: nosal.token });
    check('no salary on record: a salary-multiple rule blocks with a clear message', r.status === 422 && r.json.problems.some((p) => /salary is not on record/.test(p.message)), r.text);

    // ============================================================ the main journey
    const main = await submitted(emp.token, { loan_amount: 120000, loan_tenure_months: 12 });
    const id = main.id;
    r = await call('GET', `/api/applications/${id}`, { token: hr });
    check('HR sees the policy check (within policy) and affordability is not guessed before terms exist',
      r.json?.policy_check?.problems.length === 0 && r.json.policy_check.emi_to_income_percent === null, JSON.stringify(r.json?.policy_check));

    r = await decide(id, { action: 'approve', approved_amount: 100000, interest_rate: 12 });
    check('cannot approve straight from submitted (409)', r.status === 409 && r.json?.code === 'INVALID_TRANSITION');
    await decide(id, { action: 'review' });
    r = await decide(id, { action: 'approve', interest_rate: 12 });
    check('approval without an approved amount -> 400', r.status === 400, r.text);
    r = await decide(id, { action: 'approve', approved_amount: 100000 });
    check('approval without an interest rate -> 400', r.status === 400, r.text);
    r = await decide(id, { action: 'approve', approved_amount: 130000, interest_rate: 12 });
    check('approved amount above the requested amount -> 400', r.status === 400);
    r = await decide(id, { action: 'approve', approved_amount: 80000, interest_rate: 10, approved_tenure_months: 12, note: 'Approved' });
    check('HR approves recording amount, rate and tenure; EMI is computed', r.status === 200 && r.json?.status === 'approved' && r.json.emi_amount > 0, r.text);

    // offer revision (only before the employee accepts)
    r = await decide(id, { action: 'revise_terms', approved_amount: 100000, interest_rate: 12, approved_tenure_months: 12, note: 'Increased after review' });
    check('HR revises the offer before acceptance; EMI = 8,884.88 for 1,00,000 at 12% over 12 months', r.status === 200 && r.json?.emi_amount === 8884.88, r.text);
    r = await call('GET', `/api/applications/${id}`, { token: emp.token });
    check('employee sees the revised, distinct approved terms', Number(r.json?.approved_amount) === 100000 && Number(r.json?.interest_rate) === 12 && r.json.approved_tenure_months === 12 && Number(r.json.emi_amount) === 8884.88 && Number(r.json.loan_amount) === 120000, r.text.slice(0, 300));
    let types = await notifTypes(emp.token);
    check('employee notified of the offer and its revision', types.includes('application_approved') && types.includes('offer_revised'), types.join());
    r = await call('GET', `/api/applications/${id}`, { token: hr });
    check('HR sees affordability once terms exist: (EMI + obligations) / income', r.json?.policy_check?.emi_to_income_percent === Math.round(((8884.88 + 5000) / 60000) * 1000) / 10, JSON.stringify(r.json?.policy_check));

    // acceptance guards
    r = await call('POST', `/api/applications/${id}/disburse`, { token: hr, body: { method: 'bank_transfer', reference: `UTR-EARLY-${stamp}` } });
    check('cannot disburse before the employee accepts (409)', r.status === 409 && /not accepted/.test(r.json?.error), r.text);
    r = await call('POST', `/api/applications/${id}/accept-offer`, { token: other.token });
    check("another employee cannot accept my offer (404)", r.status === 404);
    r = await call('POST', `/api/applications/${id}/accept-offer`, { token: hr });
    check('HR cannot accept an offer on behalf of the employee (403)', r.status === 403);
    r = await call('POST', `/api/applications/${id}/accept-offer`, { token: emp.token });
    check('employee accepts the offer -> disbursement_pending', r.status === 200 && r.json?.status === 'disbursement_pending', r.text);
    r = await call('POST', `/api/applications/${id}/accept-offer`, { token: emp.token });
    check('accepting twice is refused (409)', r.status === 409);
    r = await decide(id, { action: 'revise_terms', approved_amount: 50000, interest_rate: 5 });
    check('terms cannot be revised after acceptance (409)', r.status === 409);

    // disbursement validation
    const d = (await sql("select current_date::text today, (current_date + 2)::text future, (current_date - 1)::text yesterday, (current_date + 30)::text due, current_date::text pending"))[0];
    const bad = [
      ['unknown method', { method: 'crypto', reference: `UTR-${stamp}` }],
      ['missing reference', { method: 'bank_transfer' }],
      ['reference too short', { method: 'bank_transfer', reference: 'ab' }],
      ['amount above approved', { method: 'bank_transfer', reference: `UTR-${stamp}`, amount: 100001 }],
      ['date in the future', { method: 'bank_transfer', reference: `UTR-${stamp}`, disbursed_on: d.future }],
      ['date before the offer was accepted', { method: 'bank_transfer', reference: `UTR-${stamp}`, disbursed_on: d.yesterday }],
      ['first due date not after disbursement', { method: 'bank_transfer', reference: `UTR-${stamp}`, first_due_date: d.today }],
      ['malformed date', { method: 'bank_transfer', reference: `UTR-${stamp}`, disbursed_on: '31/12/2026' }]];
    for (const [label, body] of bad) {
      r = await call('POST', `/api/applications/${id}/disburse`, { token: hr, body });
      check(`disbursement refused: ${label}`, r.status === 400, `${r.status} ${r.text}`);
    }
    r = await call('POST', `/api/applications/${id}/disburse`, { token: emp.token, body: { method: 'bank_transfer', reference: `UTR-${stamp}` } });
    check('employee cannot record a disbursement (403)', r.status === 403);

    const body = { method: 'bank_transfer', reference: `UTR-${stamp}`, first_due_date: d.due };
    const [x1, x2] = await Promise.all([call('POST', `/api/applications/${id}/disburse`, { token: hr, body }), call('POST', `/api/applications/${id}/disburse`, { token: hr, body })]);
    check('concurrent duplicate disbursement: exactly one is recorded', [x1.status, x2.status].sort().join() === '201,409', `${x1.status},${x2.status}`);
    const sched = await sql('select *, due_date::text as due_text from repayment_installments where application_id = $1 order by installment_number', [id]);
    check('12 installments generated', sched.length === 12, sched.length);
    check('principal parts add up exactly to the disbursed amount', sched.reduce((a, s) => a + cents(s.principal_amount), 0) === 10000000);
    check('installments are EMI-sized except the last, which clears the balance', sched.slice(0, 11).every((s) => Number(s.total_amount) === 8884.88) && Number(sched[11].total_amount) === 8884.85, sched.map((s) => s.total_amount).join());
    check('total interest over the loan is 6,618.53', sched.reduce((a, s) => a + cents(s.interest_amount), 0) === 661853);
    check('first installment is due on the chosen date, then monthly', sched[0].due_text === d.due && sched.every((s, i) => i === 0 || s.due_text > sched[i - 1].due_text));
    check('all installments start as scheduled', sched.every((s) => s.status === 'scheduled' && s.paid_amount === null));
    const row = (await sql('select status, disbursed_amount, disbursement_reference, disbursement_method, emi_amount, disbursed_by from applications where id=$1', [id]))[0];
    check('application records the confirmed disbursement and who confirmed it', row.status === 'disbursed' && Number(row.disbursed_amount) === 100000 && row.disbursement_reference === `UTR-${stamp}` && !!row.disbursed_by && Number(row.emi_amount) === 8884.88, JSON.stringify(row));
    r = await call('GET', `/api/applications/${id}`, { token: emp.token });
    check('employee detail: schedule, summary and no internal user id',
      r.json.repayments.length === 12 && r.json.loan_summary.remaining === 12 && r.json.loan_summary.outstanding_principal === 100000 && r.json.loan_summary.overdue === 0 && !('disbursed_by' in r.json), JSON.stringify(r.json.loan_summary));
    r = await call('GET', '/api/profile/overview', { token: emp.token });
    const loan = r.json.approved_loans.find((l) => l.id === id);
    check('overview: active loan with outstanding principal and next due date; next repayment is real',
      loan?.status === 'disbursed' && loan.outstanding_principal === 100000 && loan.remaining_installments === 12 && r.json.next_repayment?.installment_number === 1 && Number(r.json.next_repayment.total_amount) === 8884.88, JSON.stringify(loan));
    types = await notifTypes(emp.token);
    check('employee notified of acceptance and disbursement', types.includes('offer_accepted') && types.includes('loan_disbursed'), types.join());
    r = await call('POST', `/api/applications/${id}/disburse`, { token: hr, body: { method: 'bank_transfer', reference: `UTR-OTHER-${stamp}` } });
    check('a disbursed loan cannot be disbursed again', r.status === 409);
    r = await call('POST', `/api/applications/${id}/withdraw`, { token: emp.token });
    check('a disbursed loan cannot be withdrawn (409)', r.status === 409);

    // ============================================================ repayments
    const pay = (n, body = {}, token = hr) => call('POST', `/api/applications/${id}/installments/${n}/pay`, { token, body });
    r = await pay(2); check('installments must be recorded in order (409 OUT_OF_ORDER)', r.status === 409 && r.json?.code === 'OUT_OF_ORDER', r.text);
    r = await pay(1, { amount: 100 }); check('partial payment refused (400)', r.status === 400 && r.json?.code === 'AMOUNT_MISMATCH', r.text);
    r = await pay(1, { paid_on: d.future }); check('payment date in the future refused', r.status === 400);
    r = await pay(1, {}, emp.token); check('employee cannot record a payment (403)', r.status === 403);
    r = await call('POST', `/api/applications/${id}/installments/99/pay`, { token: hr, body: {} }); check('unknown installment -> 404', r.status === 404);
    r = await pay(1, { amount: 8884.88, reference: `PAY-1-${stamp}` });
    check('HR records installment 1 as received', r.status === 200 && r.json?.status === 'paid' && r.json.remaining === 11 && r.json.loan_status === 'disbursed', r.text);
    r = await pay(1); check('the same installment cannot be recorded twice (409)', r.status === 409 && r.json?.code === 'ALREADY_PAID');
    const [p2a, p2b] = await Promise.all([pay(2), pay(2)]);
    check('concurrent duplicate payment: exactly one is recorded', [p2a.status, p2b.status].sort().join() === '200,409', `${p2a.status},${p2b.status}`);
    types = await notifTypes(emp.token);
    check('employee notified of received installments', types.includes('installment_paid'));

    r = await call('POST', `/api/applications/${id}/installments/3/miss`, { token: hr });
    check('an installment that is not yet due cannot be marked missed', r.status === 409 && r.json?.code === 'NOT_OVERDUE', r.text);
    await sql("update repayment_installments set due_date = current_date - 4 where application_id = $1 and installment_number = 3", [id]); // time passes
    r = await call('GET', `/api/applications/${id}`, { token: emp.token });
    check('an unpaid installment past its date shows as overdue (computed, not stored)', r.json.repayments[2].overdue === true && r.json.repayments[2].status === 'scheduled' && r.json.loan_summary.overdue === 1);
    r = await call('GET', '/api/profile/overview', { token: emp.token });
    check('employee is told about the overdue installment', r.json.actions.some((a) => a.type === 'overdue'), JSON.stringify(r.json.actions));
    r = await call('GET', '/api/repayments?view=overdue', { token: hr });
    check('HR collections view lists it', r.status === 200 && r.json.data.some((x) => x.application_id === id && x.installment_number === 3) && r.json.summary.overdue_count >= 1, r.text.slice(0, 300));
    r = await call('GET', '/api/repayments?view=upcoming', { token: hr });
    check('HR upcoming view lists installments due in the next 30 days', r.status === 200 && Array.isArray(r.json.data));
    r = await call('GET', '/api/repayments', { token: emp.token });
    check('employees cannot open the collections view (403)', r.status === 403);
    r = await call('GET', '/api/reports/summary', { token: hr });
    check('reports: loan book shows the overdue installment and money outstanding', r.json?.book?.overdue_installments >= 1 && r.json.book.outstanding_principal >= 1 && r.json.book.collected >= 17769.76, JSON.stringify(r.json?.book));
    r = await call('POST', `/api/applications/${id}/installments/3/miss`, { token: hr });
    check('HR marks the overdue installment as missed; employee is notified', r.status === 200 && r.json?.status === 'missed' && (await notifTypes(emp.token)).includes('installment_missed'), r.text);
    r = await pay(3, { reference: `LATE-3-${stamp}` });
    check('a missed installment can still be paid later', r.status === 200 && r.json.status === 'paid', r.text);
    for (let n = 4; n <= 11; n++) { r = await pay(n); if (r.status !== 200) break; }
    r = await pay(12);
    check('recording the last installment completes the loan', r.status === 200 && r.json?.loan_status === 'completed' && r.json.remaining === 0, r.text);
    r = await call('GET', `/api/applications/${id}`, { token: emp.token });
    check('completed loan: closed, fully paid, nothing outstanding', r.json.status === 'completed' && !!r.json.closed_at && r.json.loan_summary.outstanding_principal === 0 && cents(r.json.loan_summary.paid_total) === 10661853, JSON.stringify(r.json.loan_summary));
    check('history tells the whole story in order', r.json.history.map((h) => h.to_status).join() === 'draft,submitted,under_review,approved,approved,disbursement_pending,disbursed,completed', r.json.history.map((h) => h.to_status).join());
    types = await notifTypes(emp.token);
    check('employee notified that the loan is fully repaid', types.includes('loan_completed'));
    r = await pay(12); check('nothing can be recorded on a completed loan (409)', r.status === 409);
    r = await call('GET', '/api/profile/overview', { token: emp.token });
    check('overview: no next repayment once the loan is closed', r.json.next_repayment === null);

    // ============================================================ side paths
    // withdraw while under review
    const b = await submitted(emp.token, { loan_amount: 30000 });
    r = await call('POST', `/api/applications/${b.id}/withdraw`, { token: other.token });
    check("another employee cannot withdraw my application (404)", r.status === 404);
    r = await call('POST', `/api/applications/${b.id}/withdraw`, { token: emp.token, body: { reason: 'No longer needed' } });
    check('employee withdraws a submitted application', r.status === 200 && r.json?.status === 'withdrawn', r.text);
    r = await decide(b.id, { action: 'review' });
    check('HR cannot act on a withdrawn application (409)', r.status === 409);
    r = await call('POST', `/api/applications/${b.id}/withdraw`, { token: emp.token });
    check('withdrawing twice is refused', r.status === 409);
    check('withdrawal is notified and closes the application', (await notifTypes(emp.token)).includes('application_withdrawn') && !!(await sql('select closed_at from applications where id=$1', [b.id]))[0].closed_at);

    // employee declines an approved offer
    const c = await submitted(emp.token, { loan_amount: 40000 });
    await approve(c.id);
    r = await call('POST', `/api/applications/${c.id}/withdraw`, { token: emp.token, body: { reason: 'Found a better option' } });
    check('employee declines an offer (withdraws after approval)', r.status === 200 && r.json?.status === 'withdrawn', r.text);
    r = await call('POST', `/api/applications/${c.id}/accept-offer`, { token: emp.token });
    check('a declined offer cannot be accepted afterwards (409)', r.status === 409);

    // HR cancels an offer that was already accepted
    const e = await submitted(emp.token, { loan_amount: 25000 });
    await approve(e.id, { approved_amount: 25000, interest_rate: 9 });
    await call('POST', `/api/applications/${e.id}/accept-offer`, { token: emp.token });
    r = await decide(e.id, { action: 'cancel' });
    check('cancelling an offer needs a reason (400)', r.status === 400 && r.json?.code === 'REASON_REQUIRED');
    r = await decide(e.id, { action: 'cancel', note: 'Budget frozen this quarter' });
    check('HR cancels the offer with a reason', r.status === 200 && r.json?.status === 'cancelled', r.text);
    r = await call('POST', `/api/applications/${e.id}/disburse`, { token: hr, body: { method: 'payroll', reference: `UTR-C-${stamp}` } });
    check('a cancelled offer cannot be disbursed (409)', r.status === 409);
    r = await call('GET', '/api/notifications?limit=50', { token: emp.token });
    check('employee told the offer was cancelled, with the reason', r.json.data.some((n) => n.type === 'application_cancelled' && /Budget frozen/.test(n.body || '')));

    // the same payment reference cannot be used twice
    const f = await submitted(emp.token, { loan_amount: 20000 });
    await approve(f.id, { approved_amount: 20000, interest_rate: 8 });
    await call('POST', `/api/applications/${f.id}/accept-offer`, { token: emp.token });
    r = await call('POST', `/api/applications/${f.id}/disburse`, { token: hr, body: { method: 'bank_transfer', reference: `utr-${stamp}` } });
    check('the same payment reference cannot be recorded on two loans (409, case-insensitive)', r.status === 409 && r.json?.code === 'DUPLICATE_REFERENCE', r.text);
    r = await call('POST', `/api/applications/${f.id}/disburse`, { token: hr, body: { method: 'payroll', reference: `PAYROLL-${stamp}`, amount: 15000 } });
    check('a partial disbursement (less than approved) is allowed and sizes the schedule on what was sent', r.status === 201 && r.json.disbursed_amount === 15000, r.text);
    check('0-fee sanity: that schedule principal equals the disbursed amount', (await sql('select coalesce(sum(principal_amount),0) s from repayment_installments where application_id=$1', [f.id]))[0].s == 15000);

    // discarding drafts
    const g = await completeDraft(other.token, { loan_amount: 10000 });
    const gDocs = await sql('select stored_name from documents where application_id=$1', [g.id]);
    r = await call('DELETE', `/api/applications/${g.id}`, { token: emp.token });
    check("another employee cannot discard my draft (404)", r.status === 404);
    r = await call('DELETE', `/api/applications/${g.id}`, { token: other.token });
    check('employee discards their own draft', r.status === 200);
    check('discarded draft: rows and uploaded files are gone', (await sql('select count(*) c from applications where id=$1', [g.id]))[0].c === '0' && gDocs.every((x) => !fs.existsSync(path.join(uploadDir, x.stored_name))));
    r = await call('DELETE', `/api/applications/${c.id}`, { token: emp.token });
    check('a submitted application cannot be discarded (409)', r.status === 409);

    // ============================================================ cross-cutting
    const foreign = (await db2.query('select id from applications limit 1')).rows[0];
    r = await call('POST', `/api/applications/${foreign.id}/installments/1/pay`, { token: hr, body: {} });
    check("HR cannot touch another company's loan (404)", r.status === 404);
    r = await call('POST', `/api/applications/${foreign.id}/disburse`, { token: hr, body: { method: 'bank_transfer', reference: `X-${stamp}` } });
    check("HR cannot disburse another company's loan (404)", r.status === 404);

    r = await call('GET', '/api/reports/summary', { token: hr });
    const A = r.json.applications;
    check('reports count the lifecycle stages', ['awaiting_acceptance', 'awaiting_disbursement', 'disbursed', 'completed', 'withdrawn', 'cancelled'].every((k) => A[k] !== undefined) && Number(A.completed) >= 1 && Number(A.withdrawn) >= 2 && Number(A.cancelled) >= 1, JSON.stringify(A));
    check('reports: disbursed amount = money HR confirmed as sent', r.json.metrics.disbursed_amount >= 115000, JSON.stringify(r.json.metrics));
    r = await call('GET', `/api/employees?search=${encodeURIComponent('Lifecycle main')}`, { token: hr });
    check('employee list counts approved loans across later lifecycle stages', Number(r.json.data[0]?.approved_loans) >= 3, JSON.stringify(r.json.data[0]));

    r = await call('GET', '/api/audit?limit=200', { token: hr });
    const acts = new Set(r.json.data.map((x) => x.action));
    check('audit covers every lifecycle step',
      ['LOAN_POLICY_UPDATED', 'APPLICATION_APPROVED', 'OFFER_TERMS_REVISED', 'OFFER_ACCEPTED', 'LOAN_DISBURSED', 'INSTALLMENT_PAID', 'INSTALLMENT_MISSED', 'APPLICATION_WITHDRAWN', 'APPLICATION_CANCELLED', 'APPLICATION_DRAFT_DISCARDED'].every((a) => acts.has(a)),
      [...acts].join());
    const disb = r.json.data.find((x) => x.action === 'LOAN_DISBURSED');
    check('the disbursement audit entry records who, how much and the reference', !!disb.actor_id && Number(disb.detail.amount) > 0 && /UTR|PAYROLL/i.test(disb.detail.reference), JSON.stringify(disb.detail));
  } catch (e) {
    console.error('UNEXPECTED ERROR (counted as failure):', e);
    results.push(false);
  } finally {
    // ---------------------------------------------------------------- cleanup
    const ids = (await db.query('select id from customers where email like $1', [`lifecycle-%-${stamp}@example.test`])).rows.map((x) => x.id);
    if (ids.length) {
      const files = (await db.query('select stored_name from documents where customer_id = any($1)', [ids])).rows;
      files.forEach((f) => fs.rmSync(path.join(uploadDir, f.stored_name), { force: true }));
      for (const q of ['delete from notifications where customer_id = any($1)', 'delete from password_reset_tokens where user_id = any($1)',
        'delete from repayment_installments where application_id in (select id from applications where customer_id = any($1))',
        'delete from application_status_history where application_id in (select id from applications where customer_id = any($1))',
        'delete from documents where customer_id = any($1)', 'delete from applications where customer_id = any($1)', 'delete from customers where id = any($1)']) await db.query(q, [ids]);
    }
    const o = originalPolicy || {};
    await db.query('update loan_policy set min_amount=$1, max_amount=$2, max_tenure_months=$3, salary_multiple=$4, max_emi_income_percent=$5, updated_at=now() where id=true',
      [o.min_amount ?? null, o.max_amount ?? null, o.max_tenure_months ?? null, o.salary_multiple ?? null, o.max_emi_income_percent ?? null]);
    console.log(`cleanup: removed ${ids.length} test employees, restored the original loan policy`);
    await db.end(); await db2.end();
    const failedN = results.filter((x) => !x).length;
    console.log(`\n${results.length - failedN}/${results.length} passed`);
    process.exit(failedN ? 1 : 0);
  }
})();
