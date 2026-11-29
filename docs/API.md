# API reference

Base URLs: control-api `http://localhost:4000`, company API `http://localhost:<port>` (one per company).
All JSON. Authenticated routes need `Authorization: Bearer <token>`.

**Errors.** company-api: `{ "error": "message", "code": "CODE" }`. control-api: `{ "status": "error", "message", "code", "timestamp" }`
(successes are `{ "status": "success", "data", "timestamp" }`). Stack traces, SQL and file paths are never returned.
Common codes: `VALIDATION_ERROR` 400, `UNAUTHORIZED`/`INVALID_TOKEN`/`ACCOUNT_INACTIVE` 401, `FORBIDDEN` 403, `NOT_FOUND` 404,
`INVALID_STATE`/`INVALID_TRANSITION`/`DUPLICATE` 409, `INCOMPLETE` 422, `COMPANY_SUSPENDED` 423, `TOO_MANY_ATTEMPTS` 429.
Lists are paginated with `?page=&limit=` (default 20, max 100; audit max 200) and return `{ data, total, page, limit }`.

## Company API (Employee = **E**, Corporate HR = **HR**)

| Method & path | Who | Purpose |
|---|---|---|
| `GET /health` | public | Liveness + company id (used by provisioning) |
| `POST /api/auth/register` | public | Employee self-registration (starts unverified) |
| `POST /api/auth/login` | public | `{email, password, user_type?: "staff"}` → token. 5 failures per email+IP → 15 min lockout |
| `POST /api/auth/accept-invite` | public | `{token, password}` — one-time invitation from HR; returns a session |
| `POST /api/auth/reset-password` | public | `{token, password}` — one-time reset link from HR (24 h) |
| `POST /api/auth/change-password` | E, HR | `{current_password, new_password}`; clears the temporary-password flag |
| `GET /api/auth/me` | E, HR | Current account |
| `GET /api/profile` | E, HR | Own profile + company name |
| `PATCH /api/profile` | E | `phone, address, date_of_birth, pan_number` only |
| `GET /api/profile/overview` | E | Dashboard data: verification, missing profile fields, counts, actions, approved loans, next repayment, unread count |
| `GET /api/notifications` · `POST /api/notifications/:id/read` · `POST /api/notifications/read-all` | E | Own notifications |
| `GET /api/applications` | E (own, incl. drafts) / HR (company, no drafts) | `?status=&search=` (reference, name, email, employee id) |
| `GET /api/applications/:id` | E (own) / HR | Detail with history, typed documents, repayment schedule (+ `loan_summary`, HR also gets `policy_check`) |
| `POST /api/applications` | E | Create draft `{loan_amount, loan_purpose, loan_tenure_months?, …}` |
| `PUT /api/applications/:id` | E | Edit while `draft` / `more_information_required` (incl. financials, `accept_declaration`) |
| `POST /api/applications/:id/submit` | E | Locks the row; 403 `EMPLOYMENT_NOT_VERIFIED`; 422 `INCOMPLETE` with `problems[]` |
| `POST /api/applications/:id/decision` | HR | `{action, note?, …}`: `review`, `approve` (**requires** `approved_amount` ≤ requested and `interest_rate`; optional `approved_tenure_months`; EMI is calculated), `reject`, `more_info`, `revise_terms` (only before acceptance), `cancel` (approved / awaiting disbursement). A reason (≥5 chars) is required for reject, more_info and cancel |
| `POST /api/applications/:id/accept-offer` | E | Accept the approved terms → `disbursement_pending` (409 `TERMS_MISSING` if HR has not recorded them) |
| `POST /api/applications/:id/withdraw` | E | `{reason?}` withdraw (or decline an offer) at any step before disbursement |
| `DELETE /api/applications/:id` | E | Discard an own **draft** and its documents |
| `POST /api/applications/:id/disburse` | HR | **Records** that funds were sent: `{method, reference, amount?, disbursed_on?, first_due_date?}`; creates the repayment schedule. 409 unless the employee accepted; reference unique per company |
| `POST /api/applications/:id/installments/:n/pay` | HR | Record installment *n* received `{paid_on?, reference?}`; in order, full amount only; the last one completes the loan |
| `POST /api/applications/:id/installments/:n/miss` | HR | Mark an overdue unpaid installment as missed |
| `POST /api/documents/:applicationId` | E | multipart `file` (+ `document_type`): PDF/JPG/PNG ≤ 5 MB, signature-checked |
| `DELETE /api/documents/:applicationId/:documentId` | E | While editable |
| `GET /api/documents/:applicationId/:documentId` | E (own) / HR | Authorised, audited download |
| `GET /api/employees/summary` | HR | Headcount |
| `GET /api/employees` | HR | `?search=&dept=&status=&verification=pending&sort=&order=` |
| `POST /api/employees` | HR | Create (status `invited`, verified) → invitation link |
| `POST /api/employees/import?dry_run=true` | HR | multipart CSV (≤1000 rows, ≤1 MB); per-row validation report |
| `GET/PATCH /api/employees/:id` | HR | Detail / edit permitted fields |
| `PATCH /api/employees/:id/status` | HR | `active \| inactive \| suspended` |
| `POST /api/employees/:id/invite` · `/verify-employment` · `/reset-password` | HR | Re-invite, verify employment, issue reset link |
| `GET/POST /api/users`, `PATCH /api/users/:id` | HR | Corporate HR accounts of this company (cannot change own status) |
| `GET /api/reports/summary` | HR | Counts, rates, amounts, participation, monthly trend (`?from=&to=`) |
| `GET /api/reports/applications` · `/applications/export` | HR | List / CSV export (audited, formula-safe) |
| `GET /api/repayments?view=overdue|upcoming|missed|all` | HR | Collections list across disbursed loans + book summary |
| `GET /api/policy` · `PUT /api/policy` | E (read) / HR | The company's loan policy: min/max amount, max tenure, salary multiple, advisory EMI-to-income % (null = no rule) |
| `GET /api/policy/eligibility` | E | What this employee may request under the policy (never estimated; says so when salary is missing) |
| `GET /api/audit` | HR | `?action=&actor_role=&outcome=&from=&to=` |

Any `/api/*` call returns **423** while the company is suspended.

## Control API (Super Admin)

| Method & path | Purpose |
|---|---|
| `POST /api/auth/login` · `GET /api/auth/me` | Super Admin session |
| `POST /api/auth/seed` | Development only (needs `SEED_KEY`; 404 in production) |
| `GET /api/companies` · `GET /api/companies/:id` | List / detail incl. provisioning state, health, next action (never secrets) |
| `POST /api/companies` | Register + provision `{name, domain, admin_email}`; returns provisioning state and the one-time initial HR login |
| `POST /api/companies/:id/provision` | Retry, or re-verify a company awaiting its API |
| `GET /api/companies/:id/health` | Live probe of the company's API |
| `POST /api/companies/:id/admin/reset` | New one-time password for the initial HR admin |
| `PATCH /api/companies/:id` | Edit name / domain / admin email |
| `POST /api/companies/:id/suspend` · `/resume` | Enforced inside the company database first |
| `GET /api/dashboard/global` · `/companies` | Aggregates from metrics snapshots |
| `POST /api/dashboard/metrics/:companyId` | Service-to-service push (`x-internal-key`); disabled until `INTERNAL_METRICS_KEY` is set |
| `GET /api/audit` | Platform audit (`?company=&action=&from=&to=`) |

## Loan state machine (enforced server-side)

```
draft -> submitted -> under_review -> approved -> disbursement_pending -> disbursed -> completed
                __ more_information_required (back to submitted)
under_review -> rejected              approved / disbursement_pending -> cancelled (HR)
any step before disbursement -> withdrawn (employee)
```

There is no generic "set status" endpoint; every transition is a dedicated action. The diagram with actors, rules and the
role-by-role walkthrough are in [USER_FLOWS.md](USER_FLOWS.md). Disbursement and installments are **recorded confirmations
by HR**, not payments made by the platform.
