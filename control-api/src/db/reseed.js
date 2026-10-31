// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use control-api/run-migrations.js for schema changes and create-super-admin.js for the first admin.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/reseed.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/reseed.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Resets Super Admin credentials.
 * Run: node src/db/reseed.js
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./pool');

async function reseed() {
  // Delete existing and recreate with simple credentials
  await pool.query('DELETE FROM super_admins');

  const hash = await bcrypt.hash('Admin@123456', 12);
  await pool.query(
    `INSERT INTO super_admins (email, password_hash, full_name) VALUES ($1, $2, $3)`,
    ['admin@platform.com', hash, 'Platform Admin']
  );

  console.log('✓ Super Admin reset:');
  console.log('  Email:    admin@platform.com');
  console.log('  Password: Admin@123456');
}

reseed()
  .then(() => { pool.end(); process.exit(0); })
  .catch(err => { console.error(err); pool.end(); process.exit(1); });
