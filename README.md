# Indi Rupee — Employee Loan Management Platform

Corporate partners offer loans to their employees through a platform run by Indi Rupee. Each company is
**isolated in its own database and API process**; one control plane manages the partners.

## Roles (exactly three)

| Role | Where | What they do |
|---|---|---|
| **Employee** | company-web → company-api | Apply for loans (7-step wizard with drafts), upload documents, track status, see notifications and approved terms. Sees only their own data. |
| **Corporate HR** (`corporate_hr`) | company-web → company-api | Manages their company's employees (create, invite, import CSV, verify, deactivate), sets the company loan policy, reviews and decides applications with offer terms, records disbursements and received installments, repayments view, reports, exports, company audit log. Sees only their own company. |
| **Super Admin** (`super_admin`) | control-web → control-api | Registers and provisions partner companies, suspends/resumes them, views platform audit log and aggregate dashboard. Has **no** access to individual employees' loans or documents. |

## Architecture

```
control-web (3000) ──> control-api (4000) ──> control_db        (companies, super admins, platform audit)
                            │ provisions (creates DB + role, writes env file, health-checks)
                            ▼
company-web (3001) ──> company-api  one process per company, e.g. 5001, 5002 ...
                            └──> that company's own PostgreSQL database
```

* Company identity comes from the process's own configuration (`COMPANY_ID`, `DATABASE_URL`, `JWT_SECRET`), never from a
  request. Tokens are signed per company with issuer/audience checks, so a token from one company is rejected by another.
* Control-plane tokens and company tokens use different secrets and are not interchangeable.
* `company-web` is one codebase; each company deployment points it at that company's API with `VITE_API_URL`.

## Repository layout

```
control-api/   Super Admin API, provisioning service, control migrations
control-web/   Super Admin portal (React + Vite)
company-api/   Per-company API (Employee + Corporate HR), company migrations, baseline schema
company-web/   Employee + Corporate HR portal (React + Vite)
tests/         Integration suites (npm test)
docs/          API reference, security notes, implementation report
db-backups/    Local pg_dump files (git-ignored)
```

Older `*.md` files in this folder (`QUICK_START.md`, `00_START_HERE.md`, …) were written before this work and are **not
accurate** (roles, ports, credentials). This README and `docs/` are the current documentation.

## Prerequisites

Node.js 18+ (22 used in development), PostgreSQL 14+ (18 used), a PostgreSQL superuser (or a role with `CREATEROLE` +
`CREATEDB`) for provisioning.

## First-time setup

```bash
# 1. dependencies (each package has its own node_modules)
for d in control-api company-api control-web company-web; do (cd $d && npm install); done
npm install            # repository root: used only by older scripts

# 2. control plane
createdb control_db                      # or CREATE DATABASE control_db;
cp control-api/.env.example control-api/.env     # then edit: DATABASE_URL, PG_SUPERUSER_URL, JWT_SECRET (>= 32 random chars)
cd control-api && npm run migrate        # creates and migrates the control tables

# 3. first Super Admin (password comes from the environment, never from source code)
SUPER_ADMIN_EMAIL=you@example.com SUPER_ADMIN_NAME="Your Name" SUPER_ADMIN_PASSWORD='at-least-12-characters' npm run create-super-admin
#   forgot it later?  same command with --reset appended

# 4. web apps
cp control-web/.env.example control-web/.env
cp company-web/.env.example company-web/.env
```

Companies are then created **from the Super Admin portal** (see "Registering a company"). Existing development companies
(`.env.company1` … `.env.company4`) are migrated with `cd company-api && npm run migrate`.

## Running locally

```bash
cd control-api && npm start                      # http://localhost:4000
cd company-api && npm run start:co1              # company 1 API on 5001 (uses .env.company1)
cd company-api && npm run start:company -- .env.company_<key>   # any provisioned company
cd control-web && npm run dev                    # http://localhost:3000   (Super Admin)
cd company-web && npm run dev                    # http://localhost:3001   (Employee / HR)
```

Production builds: `npm run build` in each web package (output in `dist/`). Serve over HTTPS and set
`NODE_ENV=production` for the APIs (rate limits tighten, CORS requires `ALLOWED_ORIGINS`, `/api/auth/seed` is disabled).

## Registering a company (Super Admin portal → Companies → Add)

Provisioning runs these steps, each recorded and safe to retry:
reserve key and port → create a dedicated Postgres role → create its database (other companies' roles cannot connect) →
apply the baseline schema and all company migrations → create the first Corporate HR account → write the company API's
env file (`company-api/.env.company_<key>`, git-ignored, holds the only copy of the DB password and JWT secret) → health check.

* The company stays `provisioning` (never `active`) until **its own API answers `/health`** with the matching company id.
  A new company therefore shows **Awaiting API**: start it with the command shown, then press **Verify**.
* A failed run is stored as `failed` with a sanitised error; **Retry provisioning** continues from where it stopped.
* The first HR login (email + one-time temporary password) is shown **once** and must be changed at first sign-in.
  Lost? Use `POST /api/companies/:id/admin/reset`.
* Suspending a company sets a flag **inside that company's database**; its API then answers `423` to everything until
  resumed. No data is deleted.
* Secrets are never returned by the API and are not stored in `control_db` for provisioned companies.

## Database migrations

| Package | Command | Files |
|---|---|---|
| control | `cd control-api && npm run migrate` | `src/db/control-migrations/*.sql` |
| companies | `cd company-api && npm run migrate` (all `.env.company*`) or `node src/db/run-migrations.js .env.company2` | `src/db/company-migrations/*.sql` |

Each file runs in its own transaction and is recorded in `schema_migrations`; re-running is safe. New companies get
`src/db/company-schema/000_baseline.sql` plus every later migration. Migration `001` (company) has a partial
`*.down.sql`; for a full rollback restore a `pg_dump` taken beforehand. **Take a dump before migrating real data.**
The old `seed-*.js` / `migrate-v*.js` / `clean-reseed.js` scripts are guarded and refuse to run (they predate the two-role
model and contain development passwords and destructive statements); set `ALLOW_LEGACY_SCRIPTS=1` only on a disposable
database.

## Tests

```bash
# five suites (security, provisioning, employees/reports, employee portal, loan lifecycle); services running: control-api (4000), company 1 API (5001), company 2 API (5002)
TEST_HR_EMAIL=<company 1 HR email> TEST_HR_PASSWORD=<its password> npm test
TEST_HR_EMAIL=... TEST_HR_PASSWORD=... node tests/run-all.js provisioning     # one suite
```

Optional `TEST_SUPER_ADMIN_EMAIL` / `TEST_SUPER_ADMIN_PASSWORD` make the suites exercise the real Super Admin login;
without them a Super Admin token is signed with the control-api's own code (local development only). The suites create
and delete clearly named throw-away records, and the provisioning suite creates and drops temporary databases — run them
only against a **development** environment.

## Configuration reference

**company-api** (`.env`, `.env.company<N>`): `PORT`, `COMPANY_ID`, `COMPANY_NAME`, `COMPANY_DOMAIN`, `DATABASE_URL`,
`JWT_SECRET` (unique per company, ≥ 32 chars; the process refuses to start otherwise), `JWT_EXPIRES_IN` (default `8h`),
`UPLOAD_DIR`, `ALLOWED_ORIGINS` (comma-separated), `NODE_ENV`.

**control-api** (`.env`): `PORT`, `DATABASE_URL`, `PG_SUPERUSER_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `ALLOWED_ORIGINS`,
`NODE_ENV`, `SEED_KEY` (development only, enables `/api/auth/seed`), `INTERNAL_METRICS_KEY` (enables the metrics push
endpoint), `COMPANY_API_DIR`, `COMPANY_API_HOST`, `COMPANY_API_PORT_START`, `COMPANY_WEB_ORIGIN`, `COMPANY_API_NODE_ENV`.

**web apps** (`.env`, build-time): `VITE_API_URL`, `VITE_COMPANY_NAME` (company-web); optional `VITE_COMPANY_PORTAL_URL` /
`VITE_ADMIN_PORTAL_URL` for cross-links; `VITE_SHOW_DEMO_CREDENTIALS=true` shows seeded demo logins in a **dev** build only.

## What is not built / needs your setup

* **Email delivery** — invitation and password-reset links are shown to HR to pass on; nothing is emailed.
* **Bank / lender integration** — nothing moves money. Disbursement and installments are **recorded by Corporate HR** after the real
  payment happened (with its reference); the platform then generates and tracks the repayment schedule. There are no loan
  products or credit scoring; eligibility is only the company's own loan policy (Loan Policy page).
* **Malware scanning** of uploads, **virus/AV integration**, and object storage (files live on local disk under `UPLOAD_DIR`).
* **Process management** — the control plane writes a company's config but does not start its API process; use your
  process manager / deployment pipeline. Each company also needs its own company-web build (`VITE_API_URL`).
* **HTTPS, secrets management, backups** are deployment concerns; see `docs/SECURITY.md`.

Full journey for each role (with diagrams): `docs/USER_FLOWS.md`. More detail: `docs/API.md`, `docs/SECURITY.md`, `docs/IMPLEMENTATION_REPORT.md`.
