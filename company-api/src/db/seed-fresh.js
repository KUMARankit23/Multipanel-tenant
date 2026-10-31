// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/seed-fresh.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/seed-fresh.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Fresh seed script - Creates clean demo data for testing
 * Run: node src/db/seed-fresh.js
 */

const pool = require('./pool');
const bcrypt = require('bcryptjs');

const COMPANY_ID = process.env.COMPANY_ID || 'company_1';
const SLUG = process.env.COMPANY_ID?.replace(/company_/, 'co') || 'co1';

async function seed() {
  const client = await pool.connect();
  try {
    console.log(`\n[${COMPANY_ID}] Seeding fresh demo data...\n`);

    // === STAFF USERS (company_admin, manager, officer, viewer) ===
    console.log('▶ Creating staff users...');
    
    // Delete in correct order (children first, then parents)
    await client.query('DELETE FROM application_status_history WHERE company_id = $1', [COMPANY_ID]);
    await client.query('DELETE FROM documents WHERE company_id = $1', [COMPANY_ID]);
    await client.query('DELETE FROM applications WHERE company_id = $1', [COMPANY_ID]);
    await client.query('DELETE FROM customers WHERE company_id = $1', [COMPANY_ID]);
    await client.query('DELETE FROM users WHERE company_id = $1', [COMPANY_ID]);
    
    const STAFF = [
      { full_name: 'Admin User',      email: `admin@${SLUG}.com`,      role: 'company_admin', pw: 'Admin@1234' },
      { full_name: 'Manager User',    email: `manager@${SLUG}.com`,    role: 'manager',       pw: 'Manager@1234' },
      { full_name: 'Officer User',    email: `officer@${SLUG}.com`,    role: 'officer',       pw: 'Officer@1234' },
      { full_name: 'Viewer User',     email: `viewer@${SLUG}.com`,     role: 'viewer',        pw: 'Viewer@1234' },
    ];

    for (const s of STAFF) {
      const hash = await bcrypt.hash(s.pw, 10);
      await client.query(
        `INSERT INTO users (company_id, email, password_hash, full_name, role, status)
         VALUES ($1, $2, $3, $4, $5, 'active')`,
        [COMPANY_ID, s.email, hash, s.full_name, s.role]
      );
      console.log(`  ✓ ${s.role}: ${s.email}`);
    }

    // === EMPLOYEE CUSTOMERS ===
    console.log('\n▶ Creating employees...');
    
    const EMPLOYEES = [
      { name: 'Rajesh Kumar',    phone: '9876543210', empId: 'EMP001', dept: 'IT',      designation: 'Senior Developer',  salary: 85000, pan: 'ABCDE1234F' },
      { name: 'Priya Sharma',    phone: '9876543211', empId: 'EMP002', dept: 'HR',      designation: 'HR Manager',         salary: 65000, pan: 'BCDEF1234G' },
      { name: 'Anil Singh',      phone: '9876543212', empId: 'EMP003', dept: 'Finance', designation: 'Accountant',         salary: 55000, pan: 'CDEFG1234H' },
      { name: 'Deepa Verma',     phone: '9876543213', empId: 'EMP004', dept: 'Sales',   designation: 'Sales Executive',    salary: 50000, pan: 'DEFGH1234I' },
      { name: 'Vikram Patel',    phone: '9876543214', empId: 'EMP005', dept: 'IT',      designation: 'QA Engineer',        salary: 60000, pan: 'EFGHI1234J' },
      { name: 'Sneha Gupta',     phone: '9876543215', empId: 'EMP006', dept: 'Support', designation: 'Support Lead',       salary: 52000, pan: 'FGHIJ1234K' },
    ];

    const custIds = [];
    for (const e of EMPLOYEES) {
      const hash = await bcrypt.hash('Employee@1234', 10);
      const doj = new Date(2019, Math.floor(Math.random()*12), 15);
      const dob = new Date(1990, Math.floor(Math.random()*12), 15);
      
      const r = await client.query(
        `INSERT INTO customers 
          (company_id, email, password_hash, full_name, phone, employee_id, department, 
           designation, monthly_salary, date_of_joining, date_of_birth, pan_number, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active') 
         RETURNING id`,
        [COMPANY_ID, 
         e.name.toLowerCase().replace(/ /g, '.') + '@' + SLUG + '.com',
         hash, e.name, e.phone, e.empId, e.dept, e.designation, e.salary, doj, dob, e.pan]
      );
      custIds.push(r.rows[0].id);
      console.log(`  ✓ ${e.name} (${e.empId})`);
    }

    // === LOAN APPLICATIONS ===
    console.log('\n▶ Creating loan applications...');
    
    const APPLICATIONS = [
      { status: 'draft', amount: 500000, purpose: 'Home Renovation', tenure: 60, type: 'Personal', rate: 9.5 },
      { status: 'draft', amount: 300000, purpose: 'Wedding Expenses', tenure: 36, type: 'Personal', rate: 10.5 },
      { status: 'submitted', amount: 250000, purpose: 'Education', tenure: 48, type: 'Personal', rate: 8.5 },
      { status: 'submitted', amount: 400000, purpose: 'Car Purchase', tenure: 60, type: 'Auto', rate: 9.0 },
      { status: 'approved', amount: 150000, purpose: 'Medical Emergency', tenure: 24, type: 'Personal', rate: 11.0 },
      { status: 'approved', amount: 600000, purpose: 'Business Expansion', tenure: 84, type: 'Business', rate: 10.5 },
    ];

    let appCount = 0;
    for (let i = 0; i < APPLICATIONS.length; i++) {
      const a = APPLICATIONS[i];
      const custId = custIds[i % custIds.length];
      const emi = a.tenure > 0 ? Math.round((a.amount * (1 + (a.rate / 100 * a.tenure / 12))) / a.tenure) : 0;
      const createdAt = new Date(Date.now() - (APPLICATIONS.length - i) * 2 * 24 * 60 * 60 * 1000);

      await client.query(
        `INSERT INTO applications
          (company_id, customer_id, status, loan_amount, loan_purpose, loan_tenure_months,
           loan_type, interest_rate, emi_amount, notes, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)`,
        [COMPANY_ID, custId, a.status, a.amount, a.purpose, a.tenure,
         a.type, a.rate, emi, 'Demo application', createdAt]
      );
      appCount++;
    }
    console.log(`  ✓ ${appCount} loan applications created`);

    // === AUDIT LOGS ===
    console.log('\n▶ Creating audit trail...');
    for (let i = 0; i < 5; i++) {
      const action = ['LOGIN', 'VIEW_APPLICATION', 'SUBMIT_APPLICATION'][i % 3];
      await client.query(
        `INSERT INTO audit_logs 
          (company_id, actor_id, actor_role, action, resource_type, resource_id, created_at)
         VALUES ($1, NULL, 'company_admin', $2, 'application', $3, NOW() - INTERVAL '1 hour' * $4)`,
        [COMPANY_ID, action, 'demo-id-' + i, i]
      );
    }
    console.log(`  ✓ 5 audit log entries created`);

    console.log('\n✅ Seed complete!\n');
    console.log('Demo Accounts:');
    console.log(`  Admin: admin@${SLUG}.com / Admin@1234`);
    console.log(`  Employee: rajesh.kumar@${SLUG}.com / Employee@1234\n`);

    await client.release();
  } catch (err) {
    console.error('\n❌ Seed failed:', err.message);
    console.error(err);
    await client.release();
    process.exit(1);
  }
}

seed().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
