-- 002_live_metrics
-- The Super Admin dashboard now pulls aggregate figures from each company's API
-- (GET <api_url>/internal/metrics) instead of waiting for a push that nothing sent.
-- Snapshots gain the loan-book figures. All values are aggregate counts/amounts; no
-- personal data is ever stored in control_db.

ALTER TABLE metrics_snapshots
  ADD COLUMN IF NOT EXISTS applications_last_30_days INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS active_loans              INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS completed_loans           INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS overdue_installments      INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS disbursed_amount          NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS outstanding_principal     NUMERIC(15,2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS metrics_snapshots_company_collected_idx
  ON metrics_snapshots (company_id, collected_at DESC);

-- Remember the last metrics pull per company so the dashboard can say how fresh its figures are.
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS last_metrics_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_metrics_error VARCHAR(200);
