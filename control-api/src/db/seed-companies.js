// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use control-api/run-migrations.js for schema changes and create-super-admin.js for the first admin.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/seed-companies.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/seed-companies.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Seeds 4 companies into the control DB registry.
 * Run: node src/db/seed-companies.js
 */
require('dotenv').config();
const pool = require('./pool');
const { v4: uuidv4 } = require('uuid');

const COMPANIES = [
  {
    id: uuidv4(),
    name: 'Alpha Finance Ltd',
    domain: 'localhost:3001',
    db_name: 'co1_db',
    db_user: 'co1_user',
    db_password: 'co1_pass',
    jwt_secret: 'company1_jwt_secret_change_this_in_production',
    admin_email: 'admin@alphafinance.com',
    status: 'active'
  },
  {
    id: uuidv4(),
    name: 'Beta Loans Pvt Ltd',
    domain: 'localhost:3002',
    db_name: 'co2_db',
    db_user: 'co2_user',
    db_password: 'co2_pass',
    jwt_secret: 'company2_jwt_secret_change_this_in_production',
    admin_email: 'admin@betaloans.com',
    status: 'active'
  },
  {
    id: uuidv4(),
    name: 'Gamma Credit Solutions',
    domain: 'localhost:3003',
    db_name: 'co3_db',
    db_user: 'co3_user',
    db_password: 'co3_pass',
    jwt_secret: 'company3_jwt_secret_change_this_in_production',
    admin_email: 'admin@gammacredit.com',
    status: 'active'
  },
  {
    id: uuidv4(),
    name: 'Delta Microfinance',
    domain: 'localhost:3004',
    db_name: 'co4_db',
    db_user: 'co4_user',
    db_password: 'co4_pass',
    jwt_secret: 'company4_jwt_secret_change_this_in_production',
    admin_email: 'admin@deltamicro.com',
    status: 'active'
  }
];

async function seed() {
  // Get super admin id
  const sa = await pool.query('SELECT id FROM super_admins LIMIT 1');
  const saId = sa.rows[0]?.id;

  for (const c of COMPANIES) {
    // Check if already exists
    const exists = await pool.query('SELECT id FROM companies WHERE db_name = $1', [c.db_name]);
    if (exists.rows.length > 0) {
      console.log(`  → Already exists: ${c.name} (${c.db_name})`);
      continue;
    }

    await pool.query(
      `INSERT INTO companies (id, name, domain, db_name, db_user, db_password, jwt_secret, admin_email, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [c.id, c.name, c.domain, c.db_name, c.db_user, c.db_password, c.jwt_secret, c.admin_email, c.status, saId]
    );
    console.log(`  ✓ Registered: ${c.name}`);
  }

  // Print summary
  const all = await pool.query('SELECT name, domain, admin_email, status FROM companies ORDER BY name');
  console.log('\n── Company Registry ──────────────────────────────');
  all.rows.forEach(r => console.log(`  ${r.name} | ${r.domain} | ${r.admin_email} | ${r.status}`));
}

seed()
  .then(() => { pool.end(); console.log('\n✓ Companies seeded.'); process.exit(0); })
  .catch(e => { console.error(e); pool.end(); process.exit(1); });
