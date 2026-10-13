/**
 * Seed audit log with sample entries for testing
 */
require('dotenv').config();
const pool = require('./pool');

async function seedAudit() {
  try {
    // Get super admin
    const adminResult = await pool.query('SELECT id FROM super_admins LIMIT 1');
    if (!adminResult.rows.length) {
      console.log('No super admin found. Run seed.js first.');
      return;
    }
    const admin_id = adminResult.rows[0].id;

    // Get companies
    const companiesResult = await pool.query('SELECT id, name FROM companies LIMIT 4');
    const companies = companiesResult.rows;

    // Clear existing audit logs
    await pool.query('DELETE FROM control_audit_log');

    // Seed audit entries
    const now = new Date();
    const entries = [
      { action: 'COMPANY_CREATED', company: companies[0], detail: { message: 'Company One provisioned with isolated database' }, offset: 5 },
      { action: 'COMPANY_CREATED', company: companies[1], detail: { message: 'Company Two provisioned with isolated database' }, offset: 4 },
      { action: 'COMPANY_CREATED', company: companies[2], detail: { message: 'Company Three provisioned with isolated database' }, offset: 3 },
      { action: 'COMPANY_CREATED', company: companies[3], detail: { message: 'Company Four provisioned with isolated database' }, offset: 2 },
      { action: 'SUPER_ADMIN_LOGIN', company: null, detail: { message: 'Super Admin login from 192.168.1.100' }, offset: 1 },
      { action: 'COMPANY_UPDATED', company: companies[0], detail: { message: 'Company configuration updated' }, offset: 0.5 },
    ];

    for (const entry of entries) {
      const timestamp = new Date(now.getTime() - entry.offset * 60 * 60 * 1000);
      await pool.query(
        `INSERT INTO control_audit_log (admin_id, action, target_company_id, detail, ip_address, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [admin_id, entry.action, entry.company?.id || null, JSON.stringify(entry.detail), '192.168.1.100', timestamp]
      );
    }

    console.log('✓ Audit log seeded with sample entries');
    console.log(`  Total entries: ${entries.length}`);
  } catch (err) {
    console.error('Audit seed error:', err);
  } finally {
    pool.end();
  }
}

seedAudit();
