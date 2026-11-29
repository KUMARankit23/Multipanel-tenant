// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/clean-reseed.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/clean-reseed.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Wipes all existing staff, customers and applications for a company, then
 * re-seeds with realistic data reflecting the business model:
 *   - Staff  : company_admin / manager / officer / viewer
 *   - Employees (customers) : employees of the partner company who apply for loans
 *   - Loan Applications : varied statuses, loan types and amounts
 *
 * Also adds employee_id / department / designation columns to customers if missing.
 *
 * Usage (run for each company):
 *   node src/db/clean-reseed.js dotenv_config_path=.env.company1
 *   node src/db/clean-reseed.js dotenv_config_path=.env.company2
 *   node src/db/clean-reseed.js dotenv_config_path=.env.company3
 *   node src/db/clean-reseed.js dotenv_config_path=.env.company4
 *
 * Or use the reseed-all.js wrapper to run all four at once.
 */
require('dotenv').config({ path: process.env.dotenv_config_path || '.env.company1' });
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const COMPANY_ID   = process.env.COMPANY_ID;
const COMPANY_NAME = process.env.COMPANY_NAME;

// ─── Per-company data ────────────────────────────────────────────────────────

const DATA = {

  // ── Company 1 : Alpha Finance Ltd ──────────────────────────────────────────
  company_1: {
    staff: [
      { full_name: 'Neha Gupta',    email: 'hradmin@alphafinance.com', role: 'company_admin', password: 'HRAdmin@1234'  },
      { full_name: 'Rajesh Kumar',  email: 'loanmgr@alphafinance.com', role: 'manager',       password: 'Manager@1234' },
      { full_name: 'Sunita Sharma', email: 'officer@alphafinance.com', role: 'officer',        password: 'Officer@1234' },
      { full_name: 'Amit Verma',    email: 'viewer@alphafinance.com',  role: 'viewer',         password: 'Viewer@1234'  },
    ],
    employees: [
      { full_name: 'Ravi Shankar',  email: 'emp001@alphafinance.com', password: 'Emp@1234', phone: '9801234567', department: 'Engineering',  designation: 'Senior Developer',    employee_id: 'AF-EMP-001' },
      { full_name: 'Meera Patel',   email: 'emp002@alphafinance.com', password: 'Emp@1234', phone: '9801234568', department: 'Marketing',    designation: 'Marketing Manager',   employee_id: 'AF-EMP-002' },
      { full_name: 'Arjun Singh',   email: 'emp003@alphafinance.com', password: 'Emp@1234', phone: '9801234569', department: 'Finance',      designation: 'Financial Analyst',   employee_id: 'AF-EMP-003' },
      { full_name: 'Kavita Rao',    email: 'emp004@alphafinance.com', password: 'Emp@1234', phone: '9801234570', department: 'HR',           designation: 'HR Executive',        employee_id: 'AF-EMP-004' },
      { full_name: 'Deepak Joshi',  email: 'emp005@alphafinance.com', password: 'Emp@1234', phone: '9801234571', department: 'Operations',   designation: 'Operations Lead',     employee_id: 'AF-EMP-005' },
    ],
    applications: [
      // [employee index, loan_type, amount, tenure, status, purpose]
      [0, 'Personal Loan',  300000,   36,  'approved',                  'Home renovation and interior work'],
      [1, 'Education Loan', 500000,   48,  'under_review',              'MBA program fees at IIM Bangalore'],
      [2, 'Vehicle Loan',   800000,   60,  'submitted',                 'Purchase of four-wheeler for daily commute'],
      [3, 'Medical Loan',   150000,   24,  'more_information_required', 'Surgery and post-operative care expenses'],
      [4, 'Home Loan',      2500000, 120,  'rejected',                  'Purchase of 2BHK apartment'],
      [0, 'Personal Loan',  100000,   12,  'draft',                     'Wedding expenses'],
    ],
  },

  // ── Company 2 : Beta Corp Technologies ────────────────────────────────────
  company_2: {
    staff: [
      { full_name: 'Priya Mehta',   email: 'hradmin@betacorp.com', role: 'company_admin', password: 'HRAdmin@1234'  },
      { full_name: 'Suresh Nair',   email: 'loanmgr@betacorp.com', role: 'manager',       password: 'Manager@1234' },
      { full_name: 'Ankita Desai',  email: 'officer@betacorp.com', role: 'officer',        password: 'Officer@1234' },
      { full_name: 'Vikram Bose',   email: 'viewer@betacorp.com',  role: 'viewer',         password: 'Viewer@1234'  },
    ],
    employees: [
      { full_name: 'Rohit Malhotra', email: 'emp001@betacorp.com', password: 'Emp@1234', phone: '9802234567', department: 'IT',           designation: 'Software Engineer',   employee_id: 'BC-EMP-001' },
      { full_name: 'Sneha Kapoor',   email: 'emp002@betacorp.com', password: 'Emp@1234', phone: '9802234568', department: 'Sales',        designation: 'Sales Executive',     employee_id: 'BC-EMP-002' },
      { full_name: 'Nikhil Tiwari',  email: 'emp003@betacorp.com', password: 'Emp@1234', phone: '9802234569', department: 'Accounts',     designation: 'Senior Accountant',   employee_id: 'BC-EMP-003' },
      { full_name: 'Pooja Iyer',     email: 'emp004@betacorp.com', password: 'Emp@1234', phone: '9802234570', department: 'Admin',        designation: 'Office Administrator',employee_id: 'BC-EMP-004' },
      { full_name: 'Manoj Pandey',   email: 'emp005@betacorp.com', password: 'Emp@1234', phone: '9802234571', department: 'Logistics',    designation: 'Logistics Coordinator',employee_id: 'BC-EMP-005' },
    ],
    applications: [
      [0, 'Personal Loan',  200000,  24,  'approved',                  'Debt consolidation and personal expenses'],
      [1, 'Education Loan', 350000,  36,  'submitted',                 'Online MBA program and certification courses'],
      [2, 'Vehicle Loan',   600000,  48,  'under_review',              'Purchase of two-wheeler and accessories'],
      [3, 'Medical Loan',   90000,   12,  'more_information_required', 'Knee replacement surgery and physiotherapy'],
      [4, 'Home Loan',      1800000, 120, 'rejected',                  'Purchase of residential plot in suburb'],
      [1, 'Personal Loan',  75000,   12,  'draft',                     'Festival season consumer goods purchase'],
    ],
  },

  // ── Company 3 : Gamma Retail Solutions ────────────────────────────────────
  company_3: {
    staff: [
      { full_name: 'Ananya Krishnan', email: 'hradmin@gammaretail.com', role: 'company_admin', password: 'HRAdmin@1234'  },
      { full_name: 'Sanjay Pillai',   email: 'loanmgr@gammaretail.com', role: 'manager',       password: 'Manager@1234' },
      { full_name: 'Divya Nambiar',   email: 'officer@gammaretail.com', role: 'officer',        password: 'Officer@1234' },
      { full_name: 'Kiran Menon',     email: 'viewer@gammaretail.com',  role: 'viewer',         password: 'Viewer@1234'  },
    ],
    employees: [
      { full_name: 'Arun Babu',       email: 'emp001@gammaretail.com', password: 'Emp@1234', phone: '9803234567', department: 'Retail',       designation: 'Store Manager',       employee_id: 'GR-EMP-001' },
      { full_name: 'Lakshmi Devi',    email: 'emp002@gammaretail.com', password: 'Emp@1234', phone: '9803234568', department: 'Marketing',    designation: 'Brand Executive',     employee_id: 'GR-EMP-002' },
      { full_name: 'Prasad Varma',    email: 'emp003@gammaretail.com', password: 'Emp@1234', phone: '9803234569', department: 'Finance',      designation: 'Finance Executive',   employee_id: 'GR-EMP-003' },
      { full_name: 'Swati Reddy',     email: 'emp004@gammaretail.com', password: 'Emp@1234', phone: '9803234570', department: 'Procurement',  designation: 'Purchase Officer',    employee_id: 'GR-EMP-004' },
      { full_name: 'Harish Naidu',    email: 'emp005@gammaretail.com', password: 'Emp@1234', phone: '9803234571', department: 'Warehouse',    designation: 'Warehouse Supervisor',employee_id: 'GR-EMP-005' },
    ],
    applications: [
      [0, 'Business Loan',  750000,  60,  'approved',                  'Franchise expansion and inventory purchase'],
      [1, 'Personal Loan',  180000,  24,  'under_review',              'Home interior furnishing and appliances'],
      [2, 'Vehicle Loan',   500000,  48,  'submitted',                 'Commercial delivery vehicle for business use'],
      [3, 'Education Loan', 420000,  36,  'draft',                     'Postgraduate diploma in supply chain management'],
      [4, 'Medical Loan',   120000,  18,  'more_information_required', 'Cataract surgery and optical treatment'],
      [0, 'Home Loan',      3200000, 180, 'rejected',                  'Purchase of commercial space for store'],
    ],
  },

  // ── Company 4 : Delta Manufacturing Ltd ───────────────────────────────────
  company_4: {
    staff: [
      { full_name: 'Ramesh Choudhary', email: 'hradmin@deltamfg.com', role: 'company_admin', password: 'HRAdmin@1234'  },
      { full_name: 'Kavya Shastri',    email: 'loanmgr@deltamfg.com', role: 'manager',       password: 'Manager@1234' },
      { full_name: 'Ajay Bhatt',       email: 'officer@deltamfg.com', role: 'officer',        password: 'Officer@1234' },
      { full_name: 'Sundar Moorthy',   email: 'viewer@deltamfg.com',  role: 'viewer',         password: 'Viewer@1234'  },
    ],
    employees: [
      { full_name: 'Gopal Yadav',      email: 'emp001@deltamfg.com', password: 'Emp@1234', phone: '9804234567', department: 'Production',    designation: 'Production Engineer',  employee_id: 'DM-EMP-001' },
      { full_name: 'Rekha Srivastava', email: 'emp002@deltamfg.com', password: 'Emp@1234', phone: '9804234568', department: 'Quality',       designation: 'QA Inspector',         employee_id: 'DM-EMP-002' },
      { full_name: 'Tarun Mathur',     email: 'emp003@deltamfg.com', password: 'Emp@1234', phone: '9804234569', department: 'Maintenance',   designation: 'Maintenance Technician',employee_id: 'DM-EMP-003' },
      { full_name: 'Usha Tripathi',    email: 'emp004@deltamfg.com', password: 'Emp@1234', phone: '9804234570', department: 'HR',            designation: 'HR Manager',           employee_id: 'DM-EMP-004' },
      { full_name: 'Vishal Aggarwal',  email: 'emp005@deltamfg.com', password: 'Emp@1234', phone: '9804234571', department: 'Purchase',      designation: 'Procurement Manager',  employee_id: 'DM-EMP-005' },
    ],
    applications: [
      [0, 'Vehicle Loan',   450000,  36,  'approved',                  'Purchase of company-leased car for plant visits'],
      [1, 'Personal Loan',  250000,  24,  'submitted',                 'Marriage ceremony and related expenses'],
      [2, 'Home Loan',      2200000, 120, 'under_review',              'Construction of house on ancestral land'],
      [3, 'Education Loan', 300000,  36,  'more_information_required', 'Executive MBA and leadership training program'],
      [4, 'Medical Loan',   200000,  24,  'rejected',                  'Cardiac treatment and post-surgery rehabilitation'],
      [2, 'Personal Loan',  80000,   12,  'draft',                     'Electronics and gadget purchase'],
    ],
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function ensureColumns(client) {
  // New columns on customers
  const customerCols = [
    { name: 'employee_id',  type: 'VARCHAR(50)'  },
    { name: 'department',   type: 'VARCHAR(100)' },
    { name: 'designation',  type: 'VARCHAR(150)' },
  ];
  for (const col of customerCols) {
    const exists = await client.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name='customers' AND column_name=$1`,
      [col.name]
    );
    if (!exists.rows.length) {
      await client.query(`ALTER TABLE customers ADD COLUMN ${col.name} ${col.type}`);
      console.log(`  + Added column: customers.${col.name}`);
    }
  }

  // New columns on applications
  const applicationCols = [
    { name: 'loan_type', type: 'VARCHAR(100)' },
  ];
  for (const col of applicationCols) {
    const exists = await client.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name='applications' AND column_name=$1`,
      [col.name]
    );
    if (!exists.rows.length) {
      await client.query(`ALTER TABLE applications ADD COLUMN ${col.name} ${col.type}`);
      console.log(`  + Added column: applications.${col.name}`);
    }
  }
}

async function wipeCompanyData(client, companyId) {
  // Must follow FK order: history → documents → applications → customers → users
  await client.query(`DELETE FROM application_status_history WHERE company_id=$1`, [companyId]);
  await client.query(`DELETE FROM documents WHERE company_id=$1`, [companyId]);
  await client.query(`DELETE FROM applications WHERE company_id=$1`, [companyId]);
  await client.query(`DELETE FROM customers WHERE company_id=$1`, [companyId]);
  await client.query(`DELETE FROM users WHERE company_id=$1`, [companyId]);
  console.log(`  ✓ Wiped existing data for ${companyId}`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  if (!COMPANY_ID || !DATA[COMPANY_ID]) {
    throw new Error(`Unknown or missing COMPANY_ID: "${COMPANY_ID}". Must be one of: ${Object.keys(DATA).join(', ')}`);
  }

  const { staff, employees, applications } = DATA[COMPANY_ID];
  console.log(`\n══════════════════════════════════════════════`);
  console.log(`  Reseeding: ${COMPANY_NAME} (${COMPANY_ID})`);
  console.log(`══════════════════════════════════════════════`);

  const client = await pool.connect();
  try {
    // 1. Add missing columns
    console.log('\n[1] Schema: ensuring employee columns exist');
    await ensureColumns(client);

    // 2. Wipe existing data
    console.log('\n[2] Wiping old data');
    await wipeCompanyData(client, COMPANY_ID);

    // 3. Seed staff
    console.log('\n[3] Seeding staff');
    for (const s of staff) {
      const hash = await bcrypt.hash(s.password, 10);
      await client.query(
        `INSERT INTO users (company_id, email, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4, $5)`,
        [COMPANY_ID, s.email, hash, s.full_name, s.role]
      );
      console.log(`  ✓ ${s.role.padEnd(14)} | ${s.full_name.padEnd(20)} | ${s.email}  pw: ${s.password}`);
    }

    // 4. Seed employees (customers)
    console.log('\n[4] Seeding employees (loan applicants)');
    const empIds = [];
    for (const e of employees) {
      const hash = await bcrypt.hash(e.password, 10);
      const r = await client.query(
        `INSERT INTO customers (company_id, email, password_hash, full_name, phone, employee_id, department, designation)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [COMPANY_ID, e.email, hash, e.full_name, e.phone, e.employee_id, e.department, e.designation]
      );
      empIds.push(r.rows[0].id);
      console.log(`  ✓ ${e.employee_id.padEnd(12)} | ${e.full_name.padEnd(22)} | ${e.designation.padEnd(28)} | ${e.email}`);
    }

    // 5. Seed loan applications
    console.log('\n[5] Seeding loan applications');
    for (const [empIdx, loanType, amount, tenure, status, purpose] of applications) {
      const customerId = empIds[empIdx];
      const r = await client.query(
        `INSERT INTO applications (company_id, customer_id, status, loan_amount, loan_type, loan_purpose, loan_tenure_months)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [COMPANY_ID, customerId, status, amount, loanType, purpose, tenure]
      );
      // Status history entry
      await client.query(
        `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by_role)
         VALUES ($1, $2, $3, $4, $5)`,
        [COMPANY_ID, r.rows[0].id, null, status, 'system']
      );
      const empName = employees[empIdx].full_name.padEnd(20);
      console.log(`  ✓ ${status.padEnd(26)} | ${empName} | ${loanType.padEnd(16)} | Rs ${amount.toLocaleString('en-IN').padStart(10)} / ${tenure}mo`);
    }

    // 6. Summary
    const staffCount = await client.query(`SELECT COUNT(*) FROM users WHERE company_id=$1`, [COMPANY_ID]);
    const empCount   = await client.query(`SELECT COUNT(*) FROM customers WHERE company_id=$1`, [COMPANY_ID]);
    const appCount   = await client.query(`SELECT COUNT(*) FROM applications WHERE company_id=$1`, [COMPANY_ID]);
    console.log(`\n  ── Summary ──`);
    console.log(`  Staff users  : ${staffCount.rows[0].count}`);
    console.log(`  Employees    : ${empCount.rows[0].count}`);
    console.log(`  Applications : ${appCount.rows[0].count}`);

  } finally {
    client.release();
  }

  await pool.end();
  console.log(`\n✓ ${COMPANY_NAME} seeded successfully.\n`);
}

run().catch(e => {
  console.error('\n✗ Error:', e.message);
  pool.end();
  process.exit(1);
});
