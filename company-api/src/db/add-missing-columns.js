// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/add-missing-columns.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/add-missing-columns.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Add missing columns to all tables
 */
const pool = require('./pool');

async function addColumns() {
  try {
    console.log(`\nAdding all missing columns...\n`);

    const queries = [
      // Customers columns
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50)`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone VARCHAR(30)`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS department VARCHAR(100)`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS designation VARCHAR(100)`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS monthly_salary DECIMAL(12,2)`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS date_of_joining DATE`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS date_of_birth DATE`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS pan_number VARCHAR(20)`,
      `ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT`,
      
      // Applications columns
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS loan_type VARCHAR(50)`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS notes TEXT`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS interest_rate DECIMAL(5,3)`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS emi_amount DECIMAL(15,2)`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS disbursed_amount DECIMAL(15,2)`,
    ];

    for (const q of queries) {
      try {
        await pool.query(q);
        console.log(`✓ Column added`);
      } catch (e) {
        if (!e.message.includes('already exists')) {
          console.log(`  Error: ${e.message}`);
        }
      }
    }

    console.log('\n✅ All columns ready!\n');
    process.exit(0);
  } catch (err) {
    console.error('Fatal Error:', err.message);
    process.exit(1);
  }
}

addColumns();
