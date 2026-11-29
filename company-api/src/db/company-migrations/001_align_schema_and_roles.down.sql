-- Partial rollback for 001_align_schema_and_roles.
--
-- Restores the original role names from users.legacy_role and removes the
-- append-only trigger and the role CHECK. It does NOT drop the columns,
-- tables or copied rows added by 001 (they are additive and harmless), and it
-- does not convert users.role back to the user_role enum.
-- For a full rollback restore the matching db-backups/<co>_pre_phaseA.sql dump.
--
-- Not run automatically. Apply manually with psql inside a transaction.

DROP TRIGGER IF EXISTS trg_audit_log_append_only ON audit_log;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = legacy_role WHERE legacy_role IS NOT NULL;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'officer';
DELETE FROM schema_migrations WHERE name = '001_align_schema_and_roles.sql';
