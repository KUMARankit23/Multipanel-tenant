// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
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

    // Drop old tables if they exist (with old schema) - FIRST
    await client.query(`DROP TABLE IF EXISTS documents CASCADE`);
    await client.query(`DROP TABLE IF EXISTS application_status_history CASCADE`);
    await client.query(`DROP TABLE IF EXISTS applications CASCADE`);
    await client.query(`DROP TABLE IF EXISTS customers CASCADE`);
    await client.query(`DROP TABLE IF EXISTS users CASCADE`);

    // Staff users (Company Admin, Manager, Officer, Viewer)
    await client.query(`
      CREATE TABLE users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id VARCHAR(100) NOT NULL DEFAULT current_setting('app.company_id', true),
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        role VARCHAR(30) NOT NULL DEFAULT 'officer',
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        must_change_password BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Customers (loan applicants)
    await client.query(`
      CREATE TABLE customers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id VARCHAR(100) NOT NULL,
        employee_id VARCHAR(100),
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        phone VARCHAR(30),
        department VARCHAR(100),
        designation VARCHAR(100),
        monthly_salary DECIMAL(12,2),
        address TEXT,
        pan_number VARCHAR(20),
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Loan applications
    await client.query(`
      CREATE TABLE applications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id VARCHAR(100) NOT NULL,
        customer_id UUID NOT NULL REFERENCES customers(id),
        status VARCHAR(40) NOT NULL DEFAULT 'draft',
        loan_amount DECIMAL(15,2),
        loan_purpose VARCHAR(500),
        loan_tenure_months INT,
        interest_rate DECIMAL(5,2) DEFAULT 10.5,
        emi_amount DECIMAL(12,2),
        notes TEXT,
        decided_by UUID REFERENCES users(id),
        decided_at TIMESTAMPTZ,
        decision_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Application status history — full trail of every status change
    await client.query(`
      CREATE TABLE application_status_history (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id VARCHAR(100) NOT NULL,
        application_id UUID NOT NULL REFERENCES applications(id),
        from_status VARCHAR(40),
        to_status VARCHAR(40) NOT NULL,
        changed_by UUID,
        changed_by_role VARCHAR(30),
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Documents uploaded against an application
    await client.query(`
      CREATE TABLE documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id VARCHAR(100) NOT NULL,
        application_id UUID NOT NULL REFERENCES applications(id),
        customer_id UUID NOT NULL REFERENCES customers(id),
        original_name VARCHAR(255) NOT NULL,
        stored_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100),
        size_bytes INT,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Company audit log
    await client.query(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id VARCHAR(100) NOT NULL,
        actor_id UUID,
        actor_role VARCHAR(30),
        action VARCHAR(100) NOT NULL,
        resource_type VARCHAR(50),
        resource_id UUID,
        detail JSONB,
        ip_address VARCHAR(45),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Password reset tokens
    await client.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_type VARCHAR(20) NOT NULL,
        user_id UUID NOT NULL,
        token_hash VARCHAR(255) NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Indexes for performance
    await client.query(`CREATE INDEX IF NOT EXISTS idx_applications_company ON applications(company_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_applications_customer ON applications(customer_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(company_id, status)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_customers_company ON customers(company_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_docs_application ON documents(application_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_audit_company ON audit_log(company_id, created_at DESC)`);

    await client.query('COMMIT');
    console.log(`Company DB migration completed for: ${process.env.COMPANY_ID}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

migrate().then(() => process.exit(0)).catch(() => process.exit(1));
