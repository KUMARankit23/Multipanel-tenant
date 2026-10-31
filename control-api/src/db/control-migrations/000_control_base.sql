-- 000_control_base
-- Base control-plane tables. Idempotent: on an existing control_db every statement is a no-op,
-- on a fresh (empty) database it creates what the later migrations and the API expect.
-- Create the empty database first:  createdb control_db

DO $$ BEGIN
  CREATE TYPE admin_role AS ENUM ('super_admin', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS super_admins (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(255) NOT NULL,
  role          admin_role NOT NULL DEFAULT 'super_admin',
  totp_secret   VARCHAR(255),
  status        VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_super_admins_email  ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status);

CREATE TABLE IF NOT EXISTS companies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(255) NOT NULL,
  domain      VARCHAR(255) NOT NULL UNIQUE,
  db_name     VARCHAR(100) NOT NULL UNIQUE,
  db_user     VARCHAR(100) NOT NULL UNIQUE,
  db_password VARCHAR(255) NOT NULL,
  jwt_secret  VARCHAR(255) NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'active',
  admin_email VARCHAR(255),
  created_by  UUID REFERENCES super_admins(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control_audit_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id          UUID REFERENCES super_admins(id),
  action            VARCHAR(100) NOT NULL,
  target_company_id UUID REFERENCES companies(id),
  detail            JSONB,
  ip_address        VARCHAR(45),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS metrics_snapshots (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id            UUID NOT NULL REFERENCES companies(id),
  total_applications    INT NOT NULL DEFAULT 0,
  pending_applications  INT NOT NULL DEFAULT 0,
  approved_applications INT NOT NULL DEFAULT 0,
  rejected_applications INT NOT NULL DEFAULT 0,
  total_customers       INT NOT NULL DEFAULT 0,
  collected_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
