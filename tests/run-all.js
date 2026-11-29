// Runs the integration suites against the locally running APIs, one after another.
//
//   TEST_HR_EMAIL=... TEST_HR_PASSWORD=... npm test            # all suites
//   TEST_HR_EMAIL=... TEST_HR_PASSWORD=... node tests/run-all.js employee-portal
//
// Prerequisites (see README): PostgreSQL running, migrations applied, and these processes started:
//   control-api (4000), company 1 API (5001), company 2 API (5002)
// The suites create clearly-named throw-away records (phasea-*, phasec-*, phased-* e-mails, PhaseB test
// companies) and remove them when they finish. They never touch other data.
const { spawnSync } = require('child_process');
const path = require('path');

const SUITES = [
  ['security-and-workflow', 'Authentication, isolation, loan workflow, documents, audit'],
  ['provisioning', 'Company registration, retry, activation, suspension, isolation'],
  ['employees-and-reports', 'Employee management, invitations, CSV import, reports, export'],
  ['employee-portal', 'Verification, profile, submission rules, notifications, reset'],
  ['loan-lifecycle', 'Loan policy, approval terms, acceptance, disbursement, repayments, completion, side paths'],
];
const REQUIRED_APIS = [['control-api', 'http://localhost:4000/health'], ['company 1 API', 'http://localhost:5001/health'], ['company 2 API', 'http://localhost:5002/health']];

(async () => {
  if (!process.env.TEST_HR_EMAIL || !process.env.TEST_HR_PASSWORD) {
    console.error('Set TEST_HR_EMAIL and TEST_HR_PASSWORD to a Corporate HR account of company 1.');
    process.exit(2);
  }
  for (const [name, url] of REQUIRED_APIS) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(3000) }); if (!r.ok) throw new Error(); }
    catch { console.error(`${name} is not reachable at ${url}. Start it first (see README, "Running locally").`); process.exit(2); }
  }

  const only = process.argv[2];
  const selected = SUITES.filter(([n]) => !only || n === only);
  if (!selected.length) { console.error(`Unknown suite "${only}". Suites: ${SUITES.map(s => s[0]).join(', ')}`); process.exit(2); }

  const summary = [];
  for (const [name, title] of selected) {
    console.log(`\n=== ${name}: ${title}`);
    const r = spawnSync(process.execPath, [path.join(__dirname, `${name}.test.js`)], { encoding: 'utf8', env: process.env });
    const out = (r.stdout || '') + (r.stderr || '');
    process.stdout.write(out.split('\n').filter(l => !l.startsWith('PASS')).join('\n')); // show failures and the summary only
    const m = out.match(/(\d+)\/(\d+) passed/);
    summary.push({ name, passed: m ? +m[1] : 0, total: m ? +m[2] : 0, ok: r.status === 0 });
  }

  console.log('\n=== Summary');
  for (const s of summary) console.log(`${s.ok ? 'PASS' : 'FAIL'}  ${s.name.padEnd(24)} ${s.passed}/${s.total}`);
  process.exit(summary.every(s => s.ok) ? 0 : 1);
})();
