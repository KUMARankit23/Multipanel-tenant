-- 001_company_provisioning
-- Tracks real provisioning state for each company and stops new companies from storing
-- their database password / JWT secret in control_db (those live only in the company's
-- env file). Existing rows are kept as-is and marked provisioning_status = 'legacy'.

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS company_key                  VARCHAR(50),
  ADD COLUMN IF NOT EXISTS provisioning_status          VARCHAR(20) NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS provisioning_step            VARCHAR(40),
  ADD COLUMN IF NOT EXISTS provisioning_error           TEXT,
  ADD COLUMN IF NOT EXISTS provisioning_attempts        INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS provisioned_at               TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS api_port                     INT,
  ADD COLUMN IF NOT EXISTS api_url                      VARCHAR(255),
  ADD COLUMN IF NOT EXISTS env_file                     VARCHAR(255),
  ADD COLUMN IF NOT EXISTS admin_credentials_issued_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_health_at               TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_health_ok               BOOLEAN,
  ADD COLUMN IF NOT EXISTS last_health_detail           VARCHAR(200),
  ADD COLUMN IF NOT EXISTS suspension_enforced          BOOLEAN;

ALTER TABLE companies ALTER COLUMN db_password DROP NOT NULL;
ALTER TABLE companies ALTER COLUMN jwt_secret  DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS companies_company_key_uq ON companies(company_key) WHERE company_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS companies_api_port_uq    ON companies(api_port)    WHERE api_port IS NOT NULL;

ALTER TABLE companies DROP CONSTRAINT IF EXISTS companies_status_check;
ALTER TABLE companies ADD CONSTRAINT companies_status_check
  CHECK (status IN ('provisioning', 'active', 'suspended'));

ALTER TABLE companies DROP CONSTRAINT IF EXISTS companies_provisioning_status_check;
ALTER TABLE companies ADD CONSTRAINT companies_provisioning_status_check
  CHECK (provisioning_status IN ('legacy', 'pending', 'running', 'failed', 'awaiting_api', 'complete'));
