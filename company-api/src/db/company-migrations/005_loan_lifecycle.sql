-- 005_loan_lifecycle
-- The steps after approval: offer terms and acceptance, disbursement confirmation, repayment
-- recording, loan closure, and the company's own loan policy.
--
-- Nothing here moves money. A disbursement or an installment payment exists in the database only
-- because an authorised Corporate HR user confirmed it happened and supplied the payment reference.

ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS approved_tenure_months INT,
  ADD COLUMN IF NOT EXISTS offer_accepted_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS disbursement_reference VARCHAR(100),
  ADD COLUMN IF NOT EXISTS disbursement_method    VARCHAR(30),
  ADD COLUMN IF NOT EXISTS disbursed_by           UUID,
  ADD COLUMN IF NOT EXISTS first_due_date         DATE,
  ADD COLUMN IF NOT EXISTS closed_at              TIMESTAMPTZ;

-- The same bank/payroll reference cannot be recorded against two loans.
CREATE UNIQUE INDEX IF NOT EXISTS ux_applications_disbursement_reference
  ON applications (company_id, lower(disbursement_reference))
  WHERE disbursement_reference IS NOT NULL;

ALTER TABLE repayment_installments
  ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(100),
  ADD COLUMN IF NOT EXISTS recorded_by       UUID;

CREATE INDEX IF NOT EXISTS ix_installments_due ON repayment_installments (company_id, status, due_date);
CREATE INDEX IF NOT EXISTS ix_applications_status_updated ON applications (company_id, status, updated_at DESC);

-- One row of company-level lending rules, set by Corporate HR. A NULL value means "no rule".
CREATE TABLE IF NOT EXISTS loan_policy (
  id                     BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  min_amount             NUMERIC(15,2) CHECK (min_amount IS NULL OR min_amount > 0),
  max_amount             NUMERIC(15,2) CHECK (max_amount IS NULL OR max_amount > 0),
  max_tenure_months      INT CHECK (max_tenure_months IS NULL OR max_tenure_months BETWEEN 1 AND 600),
  salary_multiple        NUMERIC(6,2) CHECK (salary_multiple IS NULL OR salary_multiple > 0),
  max_emi_income_percent NUMERIC(5,2) CHECK (max_emi_income_percent IS NULL OR max_emi_income_percent BETWEEN 1 AND 100),
  updated_by             UUID,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (min_amount IS NULL OR max_amount IS NULL OR min_amount <= max_amount)
);
INSERT INTO loan_policy (id) VALUES (true) ON CONFLICT DO NOTHING;
