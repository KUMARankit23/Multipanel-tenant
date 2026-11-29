// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/seed-staff.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/seed-staff.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Seeds staff users and test customers into a company DB.
 * Reads COMPANY_ID and DATABASE_URL from the active .env
 * Run per company:
 *   node -r dotenv/config src/db/seed-staff.js dotenv_config_path=.env.company1
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const pool = require('./pool');

const COMPANY_ID = process.env.COMPANY_ID;
const COMPANY_NAME = process.env.COMPANY_NAME;

// Use a clean domain slug (no underscores)
const SLUG = COMPANY_ID.replace(/_/g, '');  // company_1 → company1

// Staff for every company
const STAFF = [
  { full_name: 'Admin User',    email: `admin@${SLUG}.com`,   role: 'company_admin', password: 'Admin@1234' },
  { full_name: 'Sarah Manager', email: `manager@${SLUG}.com`, role: 'manager',       password: 'Manager@1234' },
  { full_name: 'John Officer',  email: `officer@${SLUG}.com`, role: 'officer',       password: 'Officer@1234' },
  { full_name: 'Lisa Viewer',   email: `viewer@${SLUG}.com`,  role: 'viewer',        password: 'Viewer@1234' },
];

// Test customers for every company
const CUSTOMERS = [
  { full_name: 'Rahul Sharma',  email: `rahul@${SLUG}.com`,  phone: '9876543210', password: 'Customer@1234' },
  { full_name: 'Priya Patel',   email: `priya@${SLUG}.com`,  phone: '9876543211', password: 'Customer@1234' },
  { full_name: 'Amit Singh',    email: `amit@${SLUG}.com`,   phone: '9876543212', password: 'Customer@1234' },
];

async function seed() {
  console.log(`\nSeeding: ${COMPANY_NAME} (${COMPANY_ID})`);
  console.log('─'.repeat(50));

  // Seed staff
  console.log('\nStaff Users:');
  for (const s of STAFF) {
    const exists = await pool.query('SELECT id FROM users WHERE email = $1', [s.email]);
    if (exists.rows.length > 0) { console.log(`  → Exists: ${s.email}`); continue; }
    const hash = await bcrypt.hash(s.password, 12);
    await pool.query(
      `INSERT INTO users (company_id, email, password_hash, full_name, role)
       VALUES ($1,$2,$3,$4,$5)`,
      [COMPANY_ID, s.email, hash, s.full_name, s.role]
    );
    console.log(`  ✓ ${s.role.padEnd(15)} ${s.email}  /  ${s.password}`);
  }

  // Seed customers
  console.log('\nTest Customers:');
  const customerIds = [];
  for (const c of CUSTOMERS) {
    const exists = await pool.query('SELECT id FROM customers WHERE email = $1', [c.email]);
    if (exists.rows.length > 0) {
      customerIds.push(exists.rows[0].id);
      console.log(`  → Exists: ${c.email}`);
      continue;
    }
    const hash = await bcrypt.hash(c.password, 12);
    const result = await pool.query(
      `INSERT INTO customers (company_id, email, password_hash, full_name, phone)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [COMPANY_ID, c.email, hash, c.full_name, c.phone]
    );
    customerIds.push(result.rows[0].id);
    console.log(`  ✓ ${c.full_name.padEnd(20)} ${c.email}  /  ${c.password}`);
  }

  // Seed sample loan applications
  console.log('\nSample Applications:');
  const APPS = [
    { purpose: 'Home Renovation',    amount: 250000, tenure: 36, status: 'submitted' },
    { purpose: 'Business Expansion', amount: 500000, tenure: 60, status: 'under_review' },
    { purpose: 'Education Loan',     amount: 150000, tenure: 24, status: 'approved' },
    { purpose: 'Medical Emergency',  amount: 75000,  tenure: 12, status: 'rejected' },
    { purpose: 'Vehicle Purchase',   amount: 350000, tenure: 48, status: 'draft' },
  ];

  for (let i = 0; i < APPS.length; i++) {
    const app = APPS[i];
    const custId = customerIds[i % customerIds.length];
    if (!custId) continue;

    const exists = await pool.query(
      'SELECT id FROM applications WHERE customer_id = $1 AND loan_purpose = $2',
      [custId, app.purpose]
    );
    if (exists.rows.length > 0) { console.log(`  → Exists: ${app.purpose}`); continue; }

    const result = await pool.query(
      `INSERT INTO applications (company_id, customer_id, status, loan_amount, loan_purpose, loan_tenure_months)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [COMPANY_ID, custId, app.status, app.amount, app.purpose, app.tenure]
    );
    const appId = result.rows[0].id;

    // Add status history
    await pool.query(
      `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by_role)
       VALUES ($1,$2,$3,$4,$5)`,
      [COMPANY_ID, appId, null, app.status, 'officer']
    );

    console.log(`  ✓ ${app.status.padEnd(20)} ₹${app.amount.toLocaleString()} - ${app.purpose}`);
  }
}

seed()
  .then(() => { pool.end(); console.log('\n✓ Done.'); process.exit(0); })
  .catch(e => { console.error(e.message); pool.end(); process.exit(1); });
