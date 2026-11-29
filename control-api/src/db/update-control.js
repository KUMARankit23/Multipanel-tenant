// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use control-api/run-migrations.js for schema changes and create-super-admin.js for the first admin.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/update-control.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/update-control.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
/**
 * Updates control_db:
 *   1. Renames companies to match the new business model
 *   2. Refreshes metrics_snapshots with realistic seeded counts
 *
 * Usage: node src/db/update-control.js
 */
require('dotenv').config();
const { Client } = require('pg');

const COMPANY_UPDATES = [
  { db_name: 'co1_db', name: 'Alpha Finance Ltd',       domain: 'localhost:3001', admin_email: 'hradmin@alphafinance.com' },
  { db_name: 'co2_db', name: 'Beta Corp Technologies',  domain: 'localhost:3002', admin_email: 'hradmin@betacorp.com'     },
  { db_name: 'co3_db', name: 'Gamma Retail Solutions',  domain: 'localhost:3003', admin_email: 'hradmin@gammaretail.com'  },
  { db_name: 'co4_db', name: 'Delta Manufacturing Ltd', domain: 'localhost:3004', admin_email: 'hradmin@deltamfg.com'     },
];

// Counts derived directly from the seeded data
// pending = submitted + under_review + more_information_required + draft
const METRICS = [
  { db_name: 'co1_db', total_apps: 6, pending: 4, approved: 1, rejected: 1, customers: 5 },
  { db_name: 'co2_db', total_apps: 6, pending: 4, approved: 1, rejected: 1, customers: 5 },
  { db_name: 'co3_db', total_apps: 6, pending: 4, approved: 1, rejected: 1, customers: 5 },
  { db_name: 'co4_db', total_apps: 6, pending: 4, approved: 1, rejected: 1, customers: 5 },
];

async function run() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    // 1. Update company names / domains / admin emails
    console.log('\n[1] Updating company registry');
    for (const u of COMPANY_UPDATES) {
      const r = await client.query(
        `UPDATE companies SET name=$1, domain=$2, admin_email=$3, updated_at=NOW()
         WHERE db_name=$4 RETURNING id, name`,
        [u.name, u.domain, u.admin_email, u.db_name]
      );
      if (r.rows.length) {
        console.log(`  ✓ ${u.db_name} → ${r.rows[0].name}`);
      } else {
        console.log(`  ✗ Not found: ${u.db_name}`);
      }
    }

    // 2. Reset and insert fresh metrics snapshots
    console.log('\n[2] Refreshing metrics_snapshots');
    await client.query('DELETE FROM metrics_snapshots');
    console.log('  Cleared old snapshots');

    for (const m of METRICS) {
      const co = await client.query('SELECT id, name FROM companies WHERE db_name=$1', [m.db_name]);
      if (!co.rows.length) {
        console.log(`  ✗ Company not found for db: ${m.db_name}`);
        continue;
      }
      const companyId = co.rows[0].id;
      await client.query(
        `INSERT INTO metrics_snapshots
           (company_id, total_applications, pending_applications, approved_applications, rejected_applications, total_customers)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [companyId, m.total_apps, m.pending, m.approved, m.rejected, m.customers]
      );
      console.log(`  ✓ Metrics inserted for ${co.rows[0].name}: apps=${m.total_apps} pending=${m.pending} approved=${m.approved} rejected=${m.rejected} customers=${m.customers}`);
    }

    // 3. Print final summary
    console.log('\n── Final Company Registry ────────────────────────────────────────');
    const companies = await client.query(
      'SELECT name, domain, db_name, admin_email, status FROM companies ORDER BY db_name'
    );
    companies.rows.forEach(r =>
      console.log(`  ${r.db_name} | ${r.name.padEnd(26)} | ${r.domain.padEnd(16)} | ${r.admin_email}`)
    );

    console.log('\n── Metrics Snapshots ─────────────────────────────────────────────');
    const snaps = await client.query(`
      SELECT co.name, ms.total_applications, ms.pending_applications,
             ms.approved_applications, ms.rejected_applications, ms.total_customers,
             ms.collected_at
      FROM metrics_snapshots ms
      JOIN companies co ON co.id = ms.company_id
      ORDER BY co.name
    `);
    snaps.rows.forEach(r =>
      console.log(`  ${r.name.padEnd(26)} apps=${r.total_applications} pending=${r.pending_applications} approved=${r.approved_applications} rejected=${r.rejected_applications} customers=${r.total_customers}`)
    );

  } finally {
    await client.end();
  }

  console.log('\n✓ Control DB updated.\n');
}

run().catch(e => {
  console.error('✗ Error:', e.message);
  process.exit(1);
});
