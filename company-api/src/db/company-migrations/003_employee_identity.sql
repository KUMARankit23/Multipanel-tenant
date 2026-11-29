-- 003_employee_identity
-- An employee id identifies one person inside a company. Enforced in the database so bulk
-- imports, manual creation and concurrent requests cannot create duplicates.
-- (Emails are already unique per company database via customers_email_key.)

CREATE UNIQUE INDEX IF NOT EXISTS ux_customers_company_employee_id
  ON customers (company_id, employee_id)
  WHERE employee_id IS NOT NULL AND employee_id <> '';

-- Invitation tokens (user_type = 'invite') are looked up by owner when HR re-issues an invite.
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_user ON password_reset_tokens (user_id, user_type);
