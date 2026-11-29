# Security model, controls and open issues

## Controls implemented

**Identity and sessions**
* Passwords: bcrypt (cost 12); policy 8–72 chars with a letter and a number (Super Admin CLI: 12–72). No plaintext storage or logging.
* JWT (HS256, `algorithms` pinned) with issuer and audience. Company tokens are signed with that company's own secret and
  audience = its `COMPANY_ID`; control-plane tokens use a different secret/issuer/audience. Cross-company and cross-plane
  tokens are rejected (tested).
* Every request re-reads the account, so deactivating an employee/HR user or suspending a Super Admin takes effect
  immediately and the role always comes from the database, not the token.
* Login: constant-time-ish unknown-user path, per-(email, IP) lockout after 5 failures for 15 minutes (in-memory, per process),
  per-IP rate limits, failed logins audited with outcome `failure`. Token lifetime 8 h by default (`JWT_EXPIRES_IN`).
* One-time tokens (invitations 7 d, password resets 24 h) are random 256-bit values stored only as SHA-256 hashes, single-use,
  and travel in the URL fragment.
* The initial HR password is generated, shown once, bcrypt-hashed in the company database and must be changed on first login.

**Authorisation (server-side on every route)**
* Exactly three roles. Employee data is filtered by the verified token's id; "not yours" and "does not exist" both return 404.
* HR is scoped by the process's `COMPANY_ID`; there is no company parameter anywhere in the company API.
* Loan status changes only through dedicated actions with a transition table, a row lock and a required reason for reject /
  request-info. Employment must be verified and the application complete before submission.
* The Super Admin has aggregate access only. The previous Super Admin approve/reject-any-loan endpoints and the fake employee
  data were removed.

**Isolation**
* One PostgreSQL database and role per company; `REVOKE ALL ... FROM PUBLIC` on new databases (another company's role cannot
  connect — tested). A company's JWT secret and DB password exist only in its env file.
* Suspension is a flag in the company's own database enforced by its API (423), data untouched.

**Data protection**
* Uploads: PDF/JPG/PNG only, 5 MB, file-signature check, server-generated names, stored under `UPLOAD_DIR`, never served
  statically; downloads check authentication, document↔application↔company ownership and role, are `no-store`/`nosniff`, and are audited.
* CSV import rejects formula cells; CSV export prefixes formula-like cells.
* SQL is parameterised; dynamic column names come only from fixed whitelists. `LIKE` input is escaped. Sort keys are whitelisted.
* Errors are generic to clients; details are logged server-side with a correlation id (`X-Request-Id`). helmet headers, CORS
  allow-list (`ALLOWED_ORIGINS`), body size limits, request validation at the API boundary.
* Audit: `audit_log` (company) and `control_audit_log` (platform) record actor, role, action, resource, outcome, IP, correlation
  id. Secret-looking keys are redacted; the company table is append-only (a trigger rejects UPDATE/DELETE).

## Open issues and limits (not fixed — be aware)

1. **Rotate the old secrets.** `company-api/.env.company1…4` (DB passwords, JWT secrets) were committed earlier. They are now
   untracked and git-ignored but **remain in git history**. Rotate those passwords/secrets, and purge history if the repo was shared.
2. **Legacy rows in `control_db.companies`** (the four test records) still hold plaintext `db_password` / `jwt_secret` values from the old design.
   The real company 1–4 APIs are not registered in the control plane.
3. **Tokens live in `localStorage`** (XSS would expose them) and there is no server-side revocation list beyond account status;
   no refresh-token rotation. Lockout and rate-limit counters are per process and reset on restart.
4. **Provisioning uses a PostgreSQL superuser** (`PG_SUPERUSER_URL`). In production use a dedicated role limited to
   `CREATEROLE`/`CREATEDB`, and keep the company-api folder writable only by the control-api service account. Env files are
   written with mode 0600, which Windows does not enforce.
5. **No malware scanning** of uploads, no encryption at rest for files or columns (PAN is stored as entered), no object storage.
6. **Audit integrity** is "append-only by trigger"; a database owner can still drop the trigger. No hash chaining or external sink.
7. **Super Admin management** (adding/suspending other admins through the product) is not built; only the CLI
   (`npm run create-super-admin`). There is no MFA (a `totp_secret` column exists, unused).
8. **No email**: invitation/reset links are handed over manually by HR; HR accounts themselves have no self-service reset.
9. **TLS and secret storage** are deployment concerns: terminate HTTPS in front of the APIs, keep env files out of images, use a secrets manager.
10. **Browser verification** covered the main flows by hand; there are no automated frontend tests, and no accessibility audit beyond labelled controls, roles and keyboard-closable dialogs.
11. The `.env.example` / README were corrected; the ~45 older `*.md` files in the repo root still describe the previous design and demo passwords.
