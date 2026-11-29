// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use control-api/run-migrations.js for schema changes and create-super-admin.js for the first admin.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/seed.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/seed.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Creates the first Super Admin account.
 * Usage: node src/db/seed.js
 * Edit the credentials below before running.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./pool');

const SUPER_ADMIN = {
  email: 'admin@platform.com',
  password: 'Admin@123456',       // Change this immediately after first login
  full_name: 'Platform Admin'
};

async function seed() {
  const existing = await pool.query('SELECT id FROM super_admins LIMIT 1');
  if (existing.rows.length > 0) {
    console.log('Super Admin already exists. Skipping seed.');
    return;
  }

  const hash = await bcrypt.hash(SUPER_ADMIN.password, 12);
  const result = await pool.query(
    `INSERT INTO super_admins (email, password_hash, full_name)
     VALUES ($1, $2, $3) RETURNING id, email, full_name`,
    [SUPER_ADMIN.email, hash, SUPER_ADMIN.full_name]
  );

  console.log('✓ Super Admin created:');
  console.log(`  Email:    ${result.rows[0].email}`);
  console.log(`  Password: ${SUPER_ADMIN.password}`);
  console.log('\n  ⚠️  Change the password immediately after first login!');
}

seed()
  .then(() => { pool.end(); process.exit(0); })
  .catch(err => { console.error(err); pool.end(); process.exit(1); });
