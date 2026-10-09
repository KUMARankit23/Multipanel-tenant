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
