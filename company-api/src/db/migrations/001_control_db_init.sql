-- ============================================================
-- CONTROL_DB INITIALIZATION
-- Super Admin Control Plane Database
-- All Super Admin data, tenant management, and global audit logs
-- ============================================================

-- Create UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types
CREATE TYPE tenant_status AS ENUM ('active', 'suspended', 'inactive');
CREATE TYPE admin_role AS ENUM ('super_admin', 'admin');

-- ============================================================
-- TENANTS TABLE - Multi-tenant company metadata
-- ============================================================
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  api_port INTEGER NOT NULL UNIQUE,
  db_name VARCHAR(100) NOT NULL UNIQUE,
  db_user VARCHAR(100) NOT NULL UNIQUE,
  db_password VARCHAR(255) NOT NULL,
  company_id VARCHAR(100) NOT NULL UNIQUE,
  jwt_secret VARCHAR(255) NOT NULL,
  facility_limit DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  status tenant_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- SUPER_ADMINS TABLE - Super Admin users
-- ============================================================
CREATE TABLE IF NOT EXISTS super_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role admin_role NOT NULL DEFAULT 'super_admin',
  totp_secret VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ
);

-- ============================================================
-- GLOBAL_AUDIT_LOGS TABLE - All platform events
-- ============================================================
CREATE TABLE IF NOT EXISTS global_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES super_admins(id) ON DELETE SET NULL,
  actor_email VARCHAR(255),
  action VARCHAR(100) NOT NULL,
  tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  resource_type VARCHAR(50),
  resource_id VARCHAR(100),
  ip_address VARCHAR(45),
  user_agent TEXT,
  metadata_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES - Performance optimization
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_company_id ON tenants(company_id);
CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status);
CREATE INDEX IF NOT EXISTS idx_global_audit_logs_actor ON global_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_global_audit_logs_tenant ON global_audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_global_audit_logs_created ON global_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_global_audit_logs_action ON global_audit_logs(action);

-- ============================================================
-- RECORD TIMESTAMPS
-- ============================================================
-- Auto-update updated_at timestamp on tenants
CREATE OR REPLACE FUNCTION update_tenants_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_tenants_updated_at
BEFORE UPDATE ON tenants
FOR EACH ROW
EXECUTE FUNCTION update_tenants_updated_at();

-- Auto-update updated_at timestamp on super_admins
CREATE OR REPLACE FUNCTION update_super_admins_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_super_admins_updated_at
BEFORE UPDATE ON super_admins
FOR EACH ROW
EXECUTE FUNCTION update_super_admins_updated_at();

-- ============================================================
-- PERMISSIONS - Control API user can only access control_db
-- ============================================================
-- This is handled by database-level user creation and GRANT commands
-- in the migration runner script
