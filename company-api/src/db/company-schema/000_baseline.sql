-- Baseline schema for a NEW company database. It is the shape existing databases reach
-- after company-migrations/001_align_schema_and_roles.sql, so baseline.json lists 001 as
-- already applied. Later migrations (002+) are applied on top by the provisioner.
-- Applied by control-api provisioning, connected as the company's own database role.

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'corporate_hr' CHECK (role IN ('corporate_hr', 'employee')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, email)
);

CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(30),
  address TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  employee_id VARCHAR(50),
  department VARCHAR(100),
  designation VARCHAR(100),
  monthly_salary NUMERIC(12,2),
  date_of_joining DATE,
  date_of_birth DATE,
  pan_number VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_customers_employee_id ON customers(company_id, employee_id);

CREATE TABLE applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(100) NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers(id),
  status VARCHAR(40) NOT NULL DEFAULT 'draft',
  loan_amount NUMERIC(15,2),
  loan_purpose VARCHAR(500),
  loan_tenure_months INT,
  notes TEXT,
  decided_by UUID REFERENCES users(id),
  decided_at TIMESTAMPTZ,
  decision_note TEXT,
  loan_type VARCHAR(50),
  interest_rate NUMERIC(5,3),
  emi_amount NUMERIC(15,2),
  approved_amount NUMERIC(15,2),
  disbursed_at TIMESTAMPTZ,
  disbursed_amount NUMERIC(15,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_applications_company_status ON applications(company_id, status);
CREATE INDEX ix_applications_customer ON applications(customer_id);

CREATE TABLE application_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(100) NOT NULL,
  application_id UUID NOT NULL REFERENCES applications(id),
  from_status VARCHAR(40),
  to_status VARCHAR(40) NOT NULL,
  changed_by UUID,
  changed_by_role VARCHAR(50),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_ash_application ON application_status_history(application_id, created_at);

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
);
CREATE INDEX ix_documents_application ON documents(application_id);
CREATE INDEX ix_documents_customer ON documents(customer_id);

CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(100) NOT NULL,
  actor_id UUID,
  actor_role VARCHAR(30),
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50),
  resource_id UUID,
  detail JSONB,
  ip_address VARCHAR(45),
  outcome VARCHAR(20) NOT NULL DEFAULT 'success',
  correlation_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_audit_log_company_created ON audit_log(company_id, created_at DESC);
CREATE INDEX ix_audit_log_action ON audit_log(action);

CREATE FUNCTION audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();

CREATE TABLE password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_type VARCHAR(20) NOT NULL,
  user_id UUID NOT NULL,
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
