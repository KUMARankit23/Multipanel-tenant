# Implementation report

Work was done in six phases (A-E plus the full loan lifecycle) on the existing codebase (same stack, three roles, database-per-company, company-specific APIs).
Nothing is committed; all changes are in the working tree.

## 1. Files changed (by area)

| Area | Changed / added |
|---|---|
| **company-api** | Rewrote `middleware/tenant.js` (token + account re-check, roles), `routes/{auth,applications,documents,employees,reports,users,audit}.js`, `helpers/audit.js`, `index.js`, `db/pool.js`. New: `routes/{profile,notifications}.js`, `middleware/tenantGate.js`, `helpers/{http,csv,invites,notify,loginGuard,employeeFields}.js`, `start-company.js`, `db/run-migrations.js`, `db/company-migrations/001–004`, `db/company-schema/` (baseline). 12 legacy scripts guarded. |
| **control-api** | Rewrote `middleware/auth.js`, `routes/{auth,companies,dashboard,audit}.js`, `index.js`. New: `services/provisioning.js`, `db/run-migrations.js`, `db/create-super-admin.js`, `db/control-migrations/000–001`. Removed `routes/loan-approvals.js`, `routes/employees.js` (Super Admin loan approval and fake data). 7 legacy scripts guarded. |
| **company-web** | New: `ApplicationWizard`, `EmployeeDashboard`, `Profile`, `AcceptInvite` (+ reset), `ChangePassword`, `NotificationBell`. Rewrote `Employees`, `Reports`, `ApplicationDetail`. Updated `App`, `Layout`, `Login`, `Dashboard`, `Applications`, `Users`. Removed `NewApplication`. |
| **control-web** | Rewrote the provisioning UI in `Companies.jsx`; removed Loan Approvals and Borrowers pages and nav; removed the displayed Super Admin password and disconnected header buttons. |
| **repo** | `tests/` (4 suites + runner), `README.md`, `docs/`, all `.env.example` files, `.gitignore`, root `package.json` (`npm test`). |

## 2. Features completed

* **Three roles only** (`employee`, `corporate_hr`, `super_admin`); the four legacy staff roles were collapsed (original names kept in `users.legacy_role`).
* **Super Admin**: real, retryable provisioning (role, database, schema, first HR login, env file, health-gated activation); suspend/resume enforced in the company; platform audit; aggregate dashboard; CLI create/reset of the Super Admin.
* **Corporate HR**: employee create / edit / deactivate / invite / verify employment / reset password; CSV bulk import with per-row validation; application review with state machine, required reasons, optional approved terms; reports (rates, amounts, participation, trend) and audited CSV export; HR account management; company audit log; search by reference/name/email/employee id.
* **Employee**: 7-step wizard with draft save/resume, uploads with progress and removal, per-field errors, reference numbers; profile; employment verification gate; notifications (bell + dashboard); application timeline; requested vs approved terms; repayments display (real rows only); forced password change; invitation acceptance; HR-issued password reset.
* **Full loan lifecycle (phase F)**: company loan policy (min/max amount, max tenure, salary multiple, advisory EMI limit) with employee eligibility; approval **requires recorded terms** (amount, rate, tenure) and computes the EMI; HR can revise terms or cancel an offer; the employee **accepts** or declines; HR **records the disbursement** (method, payment reference, amount, date) which generates the repayment schedule (reducing balance, integer-paise arithmetic, last installment clears the balance); HR **records each installment** received (in order, full amount, audited), marks overdue ones missed; the last installment **completes** the loan; employees can **withdraw** before disbursement and **discard drafts**; overdue is computed from due dates; HR collections page; loan-book figures in reports; notifications at every step; in-app password change.
* **Platform**: per-process request correlation ids, uniform error responses, pagination clamps, login lockout, upload signature checks, immutable company audit log.

## 3. API endpoints

New or materially changed endpoints are listed in `docs/API.md` (complete reference). Removed: `/api/loan-approvals/*`, `/api/employees/*` in control-api.
Behaviour changes to existing company routes: role names in tokens; `POST /applications/:id/decision` rules and optional `approved_amount` / `interest_rate`; `submit` now enforces completeness and verification; `PATCH /users/:id` only toggles status; list endpoints clamp `limit` and HR lists exclude drafts.

## 4. Database migrations

| File | Purpose |
|---|---|
| `company-migrations/001_align_schema_and_roles` | Align co2–co4 to the code's schema (legacy tables renamed `legacy_*`, data copied: 165 employees, 105 applications and their status history), consolidate roles, merge `audit_logs` into append-only `audit_log` |
| `002_tenant_state` | Suspension flag table |
| `003_employee_identity` | Unique `(company_id, employee_id)` |
| `005_loan_lifecycle` | Offer/disbursement columns, unique payment reference per company, installment payment fields, `loan_policy` |
| `004_employee_portal` | Verification columns, application reference numbers (sequence + backfill), financial/declaration fields, typed documents, `notifications`, `repayment_installments` |
| `control-migrations/000_control_base` | Idempotent base control tables (fresh installs) |
| `control-migrations/001_company_provisioning` | Provisioning state columns; secrets columns nullable |
| `company-schema/000_baseline.sql` | Clean schema for newly provisioned company databases |

All are additive or data-preserving. Backups taken: `db-backups/*_pre_phaseA.sql`, `control_pre_phaseB.sql`, `*_after_004.sql`
(no dump was taken immediately *before* 004; it is additive).

## 5. Security improvements

See `docs/SECURITY.md`: per-company JWT with issuer/audience, per-request account re-check, lockout, immutable audit,
ownership-checked document access, isolation by role/database, CSV formula safety, secret handling in provisioning,
metrics endpoint authenticated, Super Admin access to individual records removed, committed env files untracked,
demo credentials removed from the Super Admin UI and gated in the company UI, destructive legacy scripts guarded.

## 6. Tests executed (actual results)

`npm test` run from the repository against the running APIs and PostgreSQL:

| Suite | Result |
|---|---|
| security-and-workflow | **64 / 64** |
| provisioning | **51 / 51** |
| employees-and-reports | **75 / 75** |
| employee-portal | **66 / 66** |
| loan-lifecycle | **100 / 100** |
| **Total** | **356 / 356** |

Also run: production builds of both web apps (clean); a fresh-install check of the control plane on an empty database
(migrations → first admin → password reset); manual browser walk-through of the loan journey as each role (HR review and approval with terms, employee acceptance, HR disbursement, installment recording, HR repayments page, dashboards); manual browser walk-throughs of HR employee creation, invitation acceptance,
role-based navigation, reports, and the full employee wizard (validation, draft resume, upload rejection, submit, tracking, notifications).

**Not covered:** the real Super Admin password login (the suites sign a token with the control-api's code unless
`TEST_SUPER_ADMIN_*` is set); native browser dialogs and the OS file picker (stubbed in the manual run); automated frontend /
accessibility / responsive tests (none exist); email; load and multi-process concurrency beyond the two-request races tested; email.

## 7. Commands

See `README.md` ("First-time setup", "Running locally", "Tests"). Short form:
`cd control-api && npm run migrate && npm start` · `cd company-api && npm run migrate && npm run start:co1` ·
`cd control-web && npm run dev` · `cd company-web && npm run dev` · `TEST_HR_EMAIL=… TEST_HR_PASSWORD=… npm test`.

## 8. External integrations / configuration still required

Email delivery (invitations, resets); a bank/lender integration if money movement should be initiated or confirmed automatically (today HR records disbursements and installments by hand); malware scanning and durable file storage; process management for company APIs and a web build per company;
HTTPS and secrets management; scheduled backups; a restricted PostgreSQL role for provisioning; a producer for the
`INTERNAL_METRICS_KEY` metrics push if the Super Admin dashboard should show live company totals.

## 9. Known limitations / unresolved

Against the original specification, **not delivered**:

* Super Admin: partnership application/approval workflow; company search/filter/sort and detail page; API-health indicators and live metrics on the dashboard (aggregates come from snapshots that nothing pushes yet; the four development companies are not registered in the control plane); managing other Super Admins in the product; audit actor filter and detail view; any "justified, audited" access to individual employee records (aggregate-only by design).
* HR: self-service HR password reset.
* Employee: no idempotency key for draft creation (double-submit is protected; double-create of drafts is not). The loan flow has no late fees, penalty interest, partial payments, foreclosure or restructuring, and no lender-side decision step.
* Quality: no automated frontend tests; accessibility and responsive layout checked only manually at limited widths.
* Security residue: see `docs/SECURITY.md` — notably the **old committed secrets must be rotated**, tokens in `localStorage`, plaintext secrets in the four legacy control rows.
* The ~45 older markdown files in the repo root are outdated; they were left in place.
