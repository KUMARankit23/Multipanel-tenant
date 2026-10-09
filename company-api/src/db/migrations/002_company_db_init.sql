-- ============================================================
-- COMPANY DATABASE INITIALIZATION
-- This template is used for co1_db, co2_db, co3_db, co4_db
-- Each company database is completely isolated
-- ============================================================

-- Create UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types for statuses
CREATE TYPE user_role AS ENUM ('company_admin', 'manager', 'officer', 'viewer', 'customer');
CREATE TYPE user_status AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE application_status AS ENUM ('draft', 'submitted', 'pending_hr', 'under_review', 'approved', 'rejected', 'more_info', 'disbursed', 'completed', 'defaulted');
CREATE TYPE document_type AS ENUM ('gov_id', 'paystub', 'employment_letter', 'tax_return', 'bank_statement', 'other');
CREATE TYPE verification_status AS ENUM ('pending', 'verified', 'rejected', 'admin_overridden');
CREATE TYPE payment_status AS ENUM ('scheduled', 'queued', 'settled', 'failed', 'missed');

-- ============================================================
-- USERS TABLE - Company staff and customers
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255),
  full_name VARCHAR(255) NOT NULL,
  role user_role NOT NULL DEFAULT 'customer',
  department VARCHAR(100),
  employee_id VARCHAR(50),
  tenure_months INTEGER,
  gross_monthly_salary DECIMAL(12,2),
  status user_status NOT NULL DEFAULT 'active',
  must_change_password BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, email)
);

-- ============================================================
-- LOAN_APPLICATIONS TABLE - Core loan data
-- ============================================================
CREATE TABLE IF NOT EXISTS loan_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  applicant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_amount DECIMAL(12,2) NOT NULL,
  approved_amount DECIMAL(12,2),
  interest_rate DECIMAL(5,3),
  term_months INTEGER,
  purpose VARCHAR(255),
  deduction_per_paycheck DECIMAL(10,2),
  status application_status NOT NULL DEFAULT 'draft',
  underwritten_by UUID REFERENCES users(id) ON DELETE SET NULL,
  underwritten_at TIMESTAMPTZ,
  underwrite_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- APPLICATION_STATUS_HISTORY TABLE - Full audit trail
-- ============================================================
CREATE TABLE IF NOT EXISTS application_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  from_status application_status,
  to_status application_status NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_by_role user_role,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- DOCUMENTS TABLE - File uploads and verification
-- ============================================================
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_type document_type NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  file_size_bytes INTEGER,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  verification_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- REPAYMENT_SCHEDULES TABLE - Amortization schedule
-- ============================================================
CREATE TABLE IF NOT EXISTS repayment_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  cycle_number INTEGER NOT NULL,
  scheduled_date DATE NOT NULL,
  principal_amount DECIMAL(10,2) NOT NULL,
  interest_amount DECIMAL(10,2) NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL,
  payment_status payment_status NOT NULL DEFAULT 'scheduled',
  paid_amount DECIMAL(10,2) DEFAULT 0.00,
  paid_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- AUDIT_LOGS TABLE - Company-specific audit trail
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id VARCHAR(50) NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role user_role,
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50),
  resource_id VARCHAR(100),
  changes_json JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES - Performance critical for company operations
-- ============================================================

-- Users indexes
CREATE INDEX IF NOT EXISTS idx_users_company_id ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);

-- Loan applications indexes
CREATE INDEX IF NOT EXISTS idx_applications_company_id ON loan_applications(company_id);
CREATE INDEX IF NOT EXISTS idx_applications_applicant_id ON loan_applications(applicant_id);
CREATE INDEX IF NOT EXISTS idx_applications_status ON loan_applications(company_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_created_at ON loan_applications(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_applications_underwritten_by ON loan_applications(underwritten_by);

-- Application status history indexes
CREATE INDEX IF NOT EXISTS idx_status_history_application_id ON application_status_history(application_id);
CREATE INDEX IF NOT EXISTS idx_status_history_company_id ON application_status_history(company_id);
CREATE INDEX IF NOT EXISTS idx_status_history_created_at ON application_status_history(created_at DESC);

-- Documents indexes
CREATE INDEX IF NOT EXISTS idx_documents_company_id ON documents(company_id);
CREATE INDEX IF NOT EXISTS idx_documents_application_id ON documents(application_id);
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_verification ON documents(verification_status);

-- Repayment schedules indexes
CREATE INDEX IF NOT EXISTS idx_repayments_company_id ON repayment_schedules(company_id);
CREATE INDEX IF NOT EXISTS idx_repayments_application_id ON repayment_schedules(application_id);
CREATE INDEX IF NOT EXISTS idx_repayments_scheduled_date ON repayment_schedules(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_repayments_status ON repayment_schedules(payment_status);

-- Audit logs indexes (critical for compliance)
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id);

-- ============================================================
-- TRIGGERS - Auto-update timestamps
-- ============================================================
CREATE OR REPLACE FUNCTION update_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION update_users_updated_at();

CREATE OR REPLACE FUNCTION update_loan_applications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_loan_applications_updated_at
BEFORE UPDATE ON loan_applications
FOR EACH ROW
EXECUTE FUNCTION update_loan_applications_updated_at();

CREATE OR REPLACE FUNCTION update_documents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_documents_updated_at
BEFORE UPDATE ON documents
FOR EACH ROW
EXECUTE FUNCTION update_documents_updated_at();

CREATE OR REPLACE FUNCTION update_repayment_schedules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_repayment_schedules_updated_at
BEFORE UPDATE ON repayment_schedules
FOR EACH ROW
EXECUTE FUNCTION update_repayment_schedules_updated_at();

-- ============================================================
-- PERMISSIONS
-- ============================================================
-- This is handled at the database connection level
-- Each company database user only has CONNECT and USAGE on this database
