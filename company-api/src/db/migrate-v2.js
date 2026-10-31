// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/migrate-v2.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/migrate-v2.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Migration v2 — adds employee profile fields to customers table
 * and enriches applications with loan type
 * Run: node -r dotenv/config src/db/migrate-v2.js dotenv_config_path=.env.company1
 */
require('dotenv').config();
const pool = require('./pool');

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Add employee-specific fields to customers
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS department VARCHAR(100)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS designation VARCHAR(100)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS monthly_salary DECIMAL(12,2)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS date_of_joining DATE`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS date_of_birth DATE`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS pan_number VARCHAR(20)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS aadhar_number VARCHAR(20)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS emergency_contact VARCHAR(100)`);

    // Add loan type and interest to applications
    await client.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS loan_type VARCHAR(50) DEFAULT 'personal'`);
    await client.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS interest_rate DECIMAL(5,2) DEFAULT 12.00`);
    await client.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS emi_amount DECIMAL(12,2)`);
    await client.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ`);
    await client.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS disbursed_amount DECIMAL(15,2)`);

    await client.query('COMMIT');
    console.log(`✓ Migration v2 complete for: ${process.env.COMPANY_ID}`);
  } catch (err) {
    await client.query('ROLLBACK');
    // Columns may already exist — that's fine
    if (err.code === '42701') { console.log('  Columns already exist, skipping.'); }
    else { console.error('Migration v2 failed:', err.message); }
  } finally {
    client.release();
    pool.end();
  }
}

migrate();
