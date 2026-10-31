-- 004_employee_portal
-- Data model for the employee side: employment verification, application reference numbers,
-- the financial/declaration fields of the loan application, typed documents, notifications,
-- and a repayment schedule table (filled only by a future disbursement integration).

-- ---------------------------------------------------------------- employment verification
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS employment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS employment_verified_by UUID;

-- Accounts that existed before this migration keep working: they are treated as verified.
-- (New self-registered accounts start unverified; HR-created / imported / invited ones are
-- verified by HR at creation.)
UPDATE customers SET employment_verified_at = created_at WHERE employment_verified_at IS NULL;

-- ---------------------------------------------------------------- application fields
CREATE SEQUENCE IF NOT EXISTS application_reference_seq;

ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS reference                    VARCHAR(20),
  ADD COLUMN IF NOT EXISTS submitted_at                 TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS monthly_income_declared      NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS existing_monthly_obligations NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS declaration_accepted_at      TIMESTAMPTZ;

-- Number existing applications in the order they were created.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id, created_at FROM applications WHERE reference IS NULL ORDER BY created_at, id LOOP
    UPDATE applications
       SET reference = 'LN-' || to_char(r.created_at, 'YYMM') || '-' || lpad(nextval('application_reference_seq')::text, 5, '0')
     WHERE id = r.id;
  END LOOP;
END $$;

UPDATE applications a
   SET submitted_at = (SELECT MIN(h.created_at) FROM application_status_history h
                        WHERE h.application_id = a.id AND h.to_status = 'submitted')
 WHERE a.submitted_at IS NULL;

ALTER TABLE applications ALTER COLUMN reference SET DEFAULT
  ('LN-' || to_char(now(), 'YYMM') || '-' || lpad(nextval('application_reference_seq')::text, 5, '0'));
ALTER TABLE applications ALTER COLUMN reference SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_applications_reference ON applications (reference);

-- ---------------------------------------------------------------- typed documents
ALTER TABLE documents ADD COLUMN IF NOT EXISTS document_type VARCHAR(30) NOT NULL DEFAULT 'other';
ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_document_type_check;
ALTER TABLE documents ADD CONSTRAINT documents_document_type_check
  CHECK (document_type IN ('salary_slip', 'identity_proof', 'bank_statement', 'employment_letter', 'other'));

-- ---------------------------------------------------------------- notifications
CREATE TABLE IF NOT EXISTS notifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     VARCHAR(100) NOT NULL,
  customer_id    UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  type           VARCHAR(40) NOT NULL,
  title          VARCHAR(200) NOT NULL,
  body           TEXT,
  read_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_notifications_customer ON notifications (customer_id, created_at DESC);

-- ---------------------------------------------------------------- repayment schedule
-- Rows are written only by a disbursement / lender integration, which does not exist yet.
-- Until then the table is empty and the UI says so; nothing is generated or simulated.
CREATE TABLE IF NOT EXISTS repayment_installments (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id         VARCHAR(100) NOT NULL,
  application_id     UUID NOT NULL REFERENCES applications(id),
  installment_number INT NOT NULL,
  due_date           DATE NOT NULL,
  principal_amount   NUMERIC(15,2) NOT NULL,
  interest_amount    NUMERIC(15,2) NOT NULL DEFAULT 0,
  total_amount       NUMERIC(15,2) NOT NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'scheduled'
                       CHECK (status IN ('scheduled', 'paid', 'missed')),
  paid_amount        NUMERIC(15,2),
  paid_at            TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, installment_number)
);
