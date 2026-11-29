// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use control-api/run-migrations.js for schema changes and create-super-admin.js for the first admin.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/migrate.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/migrate.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
const pool = require('./pool');

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Super Admins table
    await client.query(`
      CREATE TABLE IF NOT EXISTS super_admins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(255),
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Companies registry — central record of every company environment
    await client.query(`
      CREATE TABLE IF NOT EXISTS companies (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        domain VARCHAR(255) NOT NULL UNIQUE,
        db_name VARCHAR(100) NOT NULL UNIQUE,
        db_user VARCHAR(100) NOT NULL UNIQUE,
        db_password VARCHAR(255) NOT NULL,
        jwt_secret VARCHAR(255) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        admin_email VARCHAR(255),
        created_by UUID REFERENCES super_admins(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Control audit log — every Super Admin action recorded
    await client.query(`
      CREATE TABLE IF NOT EXISTS control_audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id UUID REFERENCES super_admins(id),
        action VARCHAR(100) NOT NULL,
        target_company_id UUID REFERENCES companies(id),
        detail JSONB,
        ip_address VARCHAR(45),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Metrics snapshots — aggregate counts per company, no personal data
    await client.query(`
      CREATE TABLE IF NOT EXISTS metrics_snapshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id UUID NOT NULL REFERENCES companies(id),
        total_applications INT NOT NULL DEFAULT 0,
        pending_applications INT NOT NULL DEFAULT 0,
        approved_applications INT NOT NULL DEFAULT 0,
        rejected_applications INT NOT NULL DEFAULT 0,
        total_customers INT NOT NULL DEFAULT 0,
        collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await client.query('COMMIT');
    console.log('Control DB migration completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

migrate().then(() => process.exit(0)).catch(() => process.exit(1));
