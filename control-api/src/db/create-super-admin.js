// Creates the first Super Admin, or resets the password of an existing one, from the command line.
// Credentials come from the environment so they are never stored in source control:
//
//   SUPER_ADMIN_EMAIL=you@example.com SUPER_ADMIN_NAME="Your Name" SUPER_ADMIN_PASSWORD='at-least-12-chars' \
//     npm run create-super-admin
//   ... add  --reset  to change the password of an existing account.
//
// Needs shell access to the control database, so it is an operator action, not an API.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./pool');

const reset = process.argv.includes('--reset');
const email = (process.env.SUPER_ADMIN_EMAIL || '').toLowerCase().trim();
const name = (process.env.SUPER_ADMIN_NAME || '').trim();
const password = process.env.SUPER_ADMIN_PASSWORD || '';

function die(msg) { console.error(msg); process.exit(1); }

(async () => {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) die('Set SUPER_ADMIN_EMAIL to a valid email address.');
  if (password.length < 12 || password.length > 72) die('SUPER_ADMIN_PASSWORD must be 12-72 characters.');

  const existing = (await pool.query('SELECT id FROM super_admins WHERE email = $1', [email])).rows[0];
  const hash = await bcrypt.hash(password, 12);

  if (existing && !reset) die(`${email} already exists. Re-run with --reset to change its password.`);
  if (!existing && reset) die(`${email} does not exist; run without --reset to create it.`);

  if (existing) {
    await pool.query("UPDATE super_admins SET password_hash = $1, status = 'active', updated_at = NOW() WHERE id = $2", [hash, existing.id]);
    await pool.query('INSERT INTO control_audit_log (admin_id, action, detail) VALUES ($1, $2, $3)',
      [existing.id, 'SUPER_ADMIN_PASSWORD_RESET_CLI', JSON.stringify({ via: 'create-super-admin --reset' })]);
    console.log(`Password updated for ${email}.`);
  } else {
    if (name.length < 2) die('Set SUPER_ADMIN_NAME when creating a new admin.');
    const r = await pool.query('INSERT INTO super_admins (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id', [email, hash, name]);
    await pool.query('INSERT INTO control_audit_log (admin_id, action, detail) VALUES ($1, $2, $3)',
      [r.rows[0].id, 'SUPER_ADMIN_CREATED_CLI', JSON.stringify({ via: 'create-super-admin' })]);
    console.log(`Super Admin ${email} created.`);
  }
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });
