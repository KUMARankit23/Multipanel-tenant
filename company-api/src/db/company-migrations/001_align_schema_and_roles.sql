-- ============================================================
-- 001_align_schema_and_roles
--
-- Brings every company database (co1..co4) to the schema the
-- company-api code expects and consolidates the role model to
-- exactly two company-database roles:
--
--   employee      (rows in customers; legacy users.role = 'customer')
--   corporate_hr  (rows in users;     legacy company_admin/manager/officer/viewer)
--
-- Super Admin lives only in control_db.
--
-- Non-destructive: nothing is dropped. Legacy tables are renamed to
-- legacy_* and original role names are kept in users.legacy_role.
-- Run through src/db/run-migrations.js (single transaction per DB).
-- ============================================================

CREATE OR REPLACE FUNCTION pg_temp.map_status(s text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE s
    WHEN 'pending_hr' THEN 'submitted'
    WHEN 'more_info'  THEN 'more_information_required'
    ELSE s END
$$;

CREATE OR REPLACE FUNCTION pg_temp.map_role(r text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN r IN ('company_admin','manager','officer','viewer') THEN 'corporate_hr'
    WHEN r = 'customer' THEN 'employee'
    ELSE r END
$$;

-- ------------------------------------------------------------
-- 1. Preserve legacy-shaped tables (older design used in co2..co4)
-- ------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = 'file_path')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = 'stored_name')
     AND to_regclass('public.legacy_documents') IS NULL THEN
    ALTER TABLE documents RENAME TO legacy_documents;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'application_status_history'
               AND column_name = 'from_status' AND data_type = 'USER-DEFINED')
     AND to_regclass('public.legacy_application_status_history') IS NULL THEN
    ALTER TABLE application_status_history RENAME TO legacy_application_status_history;
  END IF;
END $$;

-- ------------------------------------------------------------
-- 2. Tables the code expects
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  application_id UUID NOT NULL REFERENCES applications(id),
  from_status VARCHAR(40),
  to_status VARCHAR(40) NOT NULL,
  changed_by UUID,
  changed_by_role VARCHAR(50),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  application_id UUID NOT NULL REFERENCES applications(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  size_bytes INT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_ash_application ON application_status_history(application_id, created_at);
CREATE INDEX IF NOT EXISTS ix_documents_application ON documents(application_id);
CREATE INDEX IF NOT EXISTS ix_documents_customer ON documents(customer_id);

-- ------------------------------------------------------------
-- 3. Missing columns
-- ------------------------------------------------------------
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS employee_id      VARCHAR(50),
  ADD COLUMN IF NOT EXISTS department       VARCHAR(100),
  ADD COLUMN IF NOT EXISTS designation      VARCHAR(100),
  ADD COLUMN IF NOT EXISTS monthly_salary   NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS date_of_joining  DATE,
  ADD COLUMN IF NOT EXISTS date_of_birth    DATE,
  ADD COLUMN IF NOT EXISTS pan_number       VARCHAR(20);

ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS loan_type        VARCHAR(50),
  ADD COLUMN IF NOT EXISTS interest_rate    NUMERIC(5,3),
  ADD COLUMN IF NOT EXISTS emi_amount       NUMERIC(15,2),
  ADD COLUMN IF NOT EXISTS approved_amount  NUMERIC(15,2),
  ADD COLUMN IF NOT EXISTS disbursed_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS disbursed_amount NUMERIC(15,2);

CREATE INDEX IF NOT EXISTS ix_customers_employee_id ON customers(company_id, employee_id);
CREATE INDEX IF NOT EXISTS ix_applications_company_status ON applications(company_id, status);
CREATE INDEX IF NOT EXISTS ix_applications_customer ON applications(customer_id);

-- ------------------------------------------------------------
-- 4. Role consolidation (users.role enum -> varchar + CHECK)
-- ------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role') = 'USER-DEFINED' THEN
    ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
    ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(50) USING role::text;
  END IF;
END $$;

ALTER TABLE users ADD COLUMN IF NOT EXISTS legacy_role VARCHAR(50);

UPDATE users SET legacy_role = role
 WHERE legacy_role IS NULL AND role NOT IN ('corporate_hr', 'employee');

UPDATE users SET role = pg_temp.map_role(role)
 WHERE role IN ('company_admin','manager','officer','viewer','customer');

ALTER TABLE users ALTER COLUMN role SET DEFAULT 'corporate_hr';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('corporate_hr', 'employee'));

-- ------------------------------------------------------------
-- 5. Copy legacy-design employees / applications / history
--    into the tables the code reads. Ids are preserved.
-- ------------------------------------------------------------
INSERT INTO customers (id, company_id, email, password_hash, full_name, status,
                       employee_id, department, monthly_salary, created_at, updated_at)
SELECT u.id, u.company_id, u.email, u.password_hash, u.full_name, u.status::text,
       u.employee_id, u.department, u.gross_monthly_salary, u.created_at, u.updated_at
  FROM users u
 WHERE u.legacy_role = 'customer'
ON CONFLICT DO NOTHING;

DO $$
BEGIN
  IF to_regclass('public.loan_applications') IS NOT NULL THEN
    INSERT INTO applications (id, company_id, customer_id, status, loan_amount, approved_amount,
                              loan_purpose, loan_tenure_months, interest_rate,
                              decided_by, decided_at, decision_note, created_at, updated_at)
    SELECT la.id, la.company_id, la.applicant_id, pg_temp.map_status(la.status::text),
           la.requested_amount, la.approved_amount, la.purpose, la.term_months, la.interest_rate,
           la.underwritten_by, la.underwritten_at, la.underwrite_note, la.created_at, la.updated_at
      FROM loan_applications la
     WHERE EXISTS (SELECT 1 FROM customers c WHERE c.id = la.applicant_id)
    ON CONFLICT DO NOTHING;
  END IF;

  IF to_regclass('public.legacy_application_status_history') IS NOT NULL THEN
    INSERT INTO application_status_history (id, company_id, application_id, from_status, to_status,
                                            changed_by, changed_by_role, note, created_at)
    SELECT h.id, h.company_id, h.application_id,
           pg_temp.map_status(h.from_status::text), pg_temp.map_status(h.to_status::text),
           h.changed_by, pg_temp.map_role(h.changed_by_role::text), h.note, h.created_at
      FROM legacy_application_status_history h
     WHERE EXISTS (SELECT 1 FROM applications a WHERE a.id = h.application_id)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- history rows already written by the current code use the old role names
UPDATE application_status_history
   SET changed_by_role = pg_temp.map_role(changed_by_role)
 WHERE changed_by_role IN ('company_admin','manager','officer','viewer','customer');

-- ------------------------------------------------------------
-- 6. Single audit table: audit_log (what the code writes).
--    Fold the older audit_logs rows into it, then make it append-only.
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_audit_log_company_created ON audit_log(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_audit_log_action ON audit_log(action);

ALTER TABLE audit_log
  ADD COLUMN IF NOT EXISTS outcome        VARCHAR(20) NOT NULL DEFAULT 'success',
  ADD COLUMN IF NOT EXISTS correlation_id VARCHAR(64);

INSERT INTO audit_log (id, company_id, actor_id, actor_role, action, resource_type,
                       resource_id, detail, ip_address, created_at)
SELECT l.id, l.company_id, l.actor_id, pg_temp.map_role(l.actor_role::text), l.action, l.resource_type,
       CASE WHEN l.resource_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN l.resource_id::uuid END,
       CASE WHEN l.resource_id IS NOT NULL
             AND l.resource_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN COALESCE(l.changes_json, '{}'::jsonb) || jsonb_build_object('resource_ref', l.resource_id)
            ELSE l.changes_json END,
       l.ip_address, l.created_at
  FROM audit_logs l
ON CONFLICT DO NOTHING;

UPDATE audit_log SET actor_role = pg_temp.map_role(actor_role)
 WHERE actor_role IN ('company_admin','manager','officer','viewer','customer');

CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_append_only ON audit_log;
CREATE TRIGGER trg_audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();
