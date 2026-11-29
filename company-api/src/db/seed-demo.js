// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/seed-demo.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/seed-demo.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Rich demo seed — employees + loan applications per company
 * Run: node -r dotenv/config src/db/seed-demo.js dotenv_config_path=.env.company1
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const COMPANY_ID = process.env.COMPANY_ID;
const SLUG = COMPANY_ID.replace(/_/g, '');

const DEPARTMENTS = ['Engineering', 'Sales', 'Finance', 'HR', 'Operations', 'Marketing'];
const DESIGNATIONS = ['Junior Engineer', 'Senior Engineer', 'Sales Executive', 'Manager', 'Team Lead', 'Analyst', 'Executive', 'VP'];
const LOAN_TYPES = ['personal', 'home', 'vehicle', 'education', 'medical', 'business'];

const EMPLOYEES = [
  { full_name: 'Rahul Sharma',   phone: '9876543210', dept: 'Engineering', desig: 'Senior Engineer',   salary: 85000,  empId: 'EMP001', pan: 'ABCPS1234D' },
  { full_name: 'Priya Patel',    phone: '9876543211', dept: 'Finance',     desig: 'Finance Analyst',   salary: 72000,  empId: 'EMP002', pan: 'BCQPT2345E' },
  { full_name: 'Amit Singh',     phone: '9876543212', dept: 'Sales',       desig: 'Sales Manager',     salary: 95000,  empId: 'EMP003', pan: 'CDRPU3456F' },
  { full_name: 'Neha Gupta',     phone: '9876543213', dept: 'HR',          desig: 'HR Executive',      salary: 55000,  empId: 'EMP004', pan: 'DESQV4567G' },
  { full_name: 'Vikram Joshi',   phone: '9876543214', dept: 'Operations',  desig: 'Team Lead',         salary: 78000,  empId: 'EMP005', pan: 'EFSRW5678H' },
  { full_name: 'Sunita Verma',   phone: '9876543215', dept: 'Marketing',   desig: 'Marketing Manager', salary: 82000,  empId: 'EMP006', pan: 'FGTSX6789I' },
  { full_name: 'Rajesh Kumar',   phone: '9876543216', dept: 'Engineering', desig: 'Junior Engineer',   salary: 45000,  empId: 'EMP007', pan: 'GHUTY7890J' },
  { full_name: 'Kavya Reddy',    phone: '9876543217', dept: 'Finance',     desig: 'VP Finance',        salary: 150000, empId: 'EMP008', pan: 'HIVUZ8901K' },
];

const APPLICATIONS = [
  { purpose: 'Home Renovation',      type: 'home',      amount: 500000, tenure: 60, status: 'approved',    rate: 8.5,  note: 'Approved. CIBIL score 780.' },
  { purpose: 'Vehicle Purchase',     type: 'vehicle',   amount: 350000, tenure: 48, status: 'approved',    rate: 9.0,  note: 'Approved. Down payment confirmed.' },
  { purpose: 'Children Education',   type: 'education', amount: 200000, tenure: 36, status: 'submitted',   rate: 7.5,  note: null },
  { purpose: 'Medical Emergency',    type: 'medical',   amount: 75000,  tenure: 12, status: 'under_review',rate: 10.0, note: null },
  { purpose: 'Business Capital',     type: 'business',  amount: 1000000,tenure: 84, status: 'rejected',    rate: 12.0, note: 'Rejected. Insufficient collateral.' },
  { purpose: 'Personal Expenses',    type: 'personal',  amount: 150000, tenure: 24, status: 'more_information_required', rate: 11.5, note: 'Need last 3 months salary slips.' },
  { purpose: 'Plot Purchase',        type: 'home',      amount: 2500000,tenure: 120,status: 'submitted',   rate: 8.0,  note: null },
  { purpose: 'Laptop & Electronics', type: 'personal',  amount: 80000,  tenure: 18, status: 'approved',    rate: 11.0, note: 'Approved. Auto-debit set up.' },
];

async function run() {
  console.log(`\n[${process.env.COMPANY_NAME}] Seeding rich demo data...`);

  // Clear old data safely
  await pool.query(`DELETE FROM application_status_history WHERE company_id = $1`, [COMPANY_ID]);
  await pool.query(`DELETE FROM documents WHERE company_id = $1`, [COMPANY_ID]);
  await pool.query(`DELETE FROM applications WHERE company_id = $1`, [COMPANY_ID]);
  await pool.query(`DELETE FROM customers WHERE company_id = $1`, [COMPANY_ID]);
  console.log('  Cleared old data');

  // Re-seed staff (keep existing or recreate)
  const STAFF = [
    { full_name: 'Loan Admin',     email: `admin@${SLUG}.com`,   role: 'company_admin', pw: 'Admin@1234'   },
    { full_name: 'Ananya Singh',   email: `manager@${SLUG}.com`, role: 'manager',       pw: 'Manager@1234' },
    { full_name: 'Deepak Verma',   email: `officer@${SLUG}.com`, role: 'officer',       pw: 'Officer@1234' },
    { full_name: 'Ritu Sharma',    email: `viewer@${SLUG}.com`,  role: 'viewer',        pw: 'Viewer@1234'  },
  ];
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [COMPANY_ID]);
  for (const s of STAFF) {
    const hash = await bcrypt.hash(s.pw, 10);
    await pool.query(
      `INSERT INTO users (company_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5)`,
      [COMPANY_ID, s.email, hash, s.full_name, s.role]
    );
  }
  console.log(`  ✓ ${STAFF.length} staff users created`);

  // Get manager/officer ids for decisions
  const mgr = await pool.query(`SELECT id FROM users WHERE role='manager' AND company_id=$1 LIMIT 1`, [COMPANY_ID]);
  const mgrId = mgr.rows[0]?.id;

  // Seed employees
  const custIds = [];
  for (const e of EMPLOYEES) {
    const hash = await bcrypt.hash('Employee@1234', 10);
    const doj = new Date(2018 + Math.floor(Math.random()*6), Math.floor(Math.random()*12), 1);
    const dob = new Date(1985 + Math.floor(Math.random()*15), Math.floor(Math.random()*12), 1);
    const r = await pool.query(
      `INSERT INTO customers 
        (company_id, email, password_hash, full_name, phone, employee_id, department, designation, monthly_salary, date_of_joining, date_of_birth, pan_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [COMPANY_ID, `${e.full_name.toLowerCase().replace(/ /g,'.')}@${SLUG}.com`,
       hash, e.full_name, e.phone, e.empId, e.dept, e.desig, e.salary, doj, dob, e.pan]
    );
    custIds.push(r.rows[0].id);
  }
  console.log(`  ✓ ${EMPLOYEES.length} employees seeded`);

  // Seed applications
  for (let i = 0; i < APPLICATIONS.length; i++) {
    const a = APPLICATIONS[i];
    const custId = custIds[i % custIds.length];
    const emi = a.tenure > 0 ? Math.round((a.amount * (1 + (a.rate/100 * a.tenure/12))) / a.tenure) : 0;

    const createdAt = new Date(Date.now() - (APPLICATIONS.length - i) * 3 * 24 * 60 * 60 * 1000);

    const r = await pool.query(
      `INSERT INTO applications
        (company_id, customer_id, status, loan_amount, loan_purpose, loan_tenure_months,
         loan_type, interest_rate, emi_amount, notes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING id`,
      [COMPANY_ID, custId, a.status, a.amount, a.purpose, a.tenure,
       a.type, a.rate, emi, a.note, createdAt]
    );
    const appId = r.rows[0].id;

    // Status history
    await pool.query(
      `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by_role, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [COMPANY_ID, appId, null, 'submitted', 'customer', new Date(createdAt.getTime() + 60000)]
    );

    if (['under_review','approved','rejected','more_information_required'].includes(a.status)) {
      await pool.query(
        `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role, created_at)
         VALUES ($1,$2,'submitted','under_review',$3,'officer',$4)`,
        [COMPANY_ID, appId, mgrId, new Date(createdAt.getTime() + 2 * 60 * 60 * 1000)]
      );
    }
    if (['approved','rejected'].includes(a.status)) {
      const decidedAt = new Date(createdAt.getTime() + 5 * 60 * 60 * 1000);
      await pool.query(
        `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
         VALUES ($1,$2,'under_review',$3,$4,'manager',$5,$6)`,
        [COMPANY_ID, appId, a.status, mgrId, a.note, decidedAt]
      );
      await pool.query(
        `UPDATE applications SET decided_by=$1, decided_at=$2, decision_note=$3 WHERE id=$4`,
        [mgrId, decidedAt, a.note, appId]
      );
      if (a.status === 'approved') {
        await pool.query(
          `UPDATE applications SET disbursed_at=$1, disbursed_amount=$2 WHERE id=$3`,
          [new Date(decidedAt.getTime() + 24*60*60*1000), a.amount, appId]
        );
      }
    }
    if (a.status === 'more_information_required') {
      await pool.query(
        `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
         VALUES ($1,$2,'under_review','more_information_required',$3,'officer',$4,$5)`,
        [COMPANY_ID, appId, mgrId, a.note, new Date(createdAt.getTime() + 3*60*60*1000)]
      );
    }
  }
  console.log(`  ✓ ${APPLICATIONS.length} loan applications with full history`);

  // Push metrics snapshot
  const stats = await pool.query(
    `SELECT
       COUNT(*) total,
       COUNT(*) FILTER (WHERE status IN ('submitted','under_review','more_information_required')) pending,
       COUNT(*) FILTER (WHERE status='approved') approved,
       COUNT(*) FILTER (WHERE status='rejected') rejected
     FROM applications WHERE company_id=$1`, [COMPANY_ID]
  );
  const s = stats.rows[0];
  const custCount = await pool.query(`SELECT COUNT(*) FROM customers WHERE company_id=$1`, [COMPANY_ID]);

  console.log(`\n  Summary: ${s.total} apps | ${s.pending} pending | ${s.approved} approved | ${s.rejected} rejected | ${custCount.rows[0].count} employees`);

  await pool.end();
  console.log('  ✓ Done.\n');
}

run().catch(e => { console.error(e.message); pool.end(); process.exit(1); });
