# Multi-Company Loan Management Platform

One Super Admin controls everything. Each company runs completely isolated — its own database, its own API instance, its own frontend.

---

## Architecture

```
Super Admin Portal (control-web :3000)
        ↕
Control API (control-api :4000)
        ↕
PostgreSQL: control_db

Company 1 Portal (company-web :3001) ← VITE_COMPANY_NAME=Company One
        ↕
Company 1 API (company-api :5001) ← .env.company1
        ↕
PostgreSQL: co1_db

Company 2 Portal ← deploy separately with .env pointing to :5002 / co2_db
...and so on for Company 3, 4, N
```

**Isolation rule:** A token issued by Company 1's API is rejected by Company 2's API. The `company_id` is read from the server's own `.env` — never from the request.

---

## Tech Stack

| Layer     | Technology               |
|-----------|--------------------------|
| Frontend  | React.js + Vite          |
| Backend   | Node.js + Express        |
| Database  | PostgreSQL (1 DB/company)|
| Auth      | JWT + bcrypt             |
| Files     | Multer (local storage)   |

---

## Project Structure

```
loan-platform/
├── control-api/       ← Super Admin backend (port 4000)
├── control-web/       ← Super Admin React portal (port 3000)
├── company-api/       ← Company backend (one instance per company)
└── company-web/       ← Company React portal (staff + customers)
```

---

## Quick Start

### 1. Prerequisites
- Node.js 18+
- PostgreSQL running locally

### 2. Create Databases

```bash
# Create control DB
cd control-api
cp .env.example .env        # edit DATABASE_URL if needed
node src/db/setup.js        # creates control_db
node src/db/migrate.js      # creates tables
node src/db/seed.js         # creates first Super Admin
```

```bash
# Create all 4 company DBs
cd company-api
node src/db/setup-all-companies.js   # creates co1_db, co2_db, co3_db, co4_db
node migrate-all.js                  # runs migrations for all 4
```

### 3. Start the Control API

```bash
cd control-api
npm run dev
# → http://localhost:4000
```

### 4. Start Company APIs (one terminal each)

```bash
cd company-api
npm run dev:co1    # port 5001
npm run dev:co2    # port 5002
npm run dev:co3    # port 5003
npm run dev:co4    # port 5004
```

### 5. Start the Control Web (Super Admin portal)

```bash
cd control-web
npm run dev
# → http://localhost:3000
# Login: admin@platform.com / Admin@123456
```

### 6. Start the Company Web

```bash
cd company-web
# Edit .env → set VITE_API_URL and VITE_COMPANY_NAME for whichever company
npm run dev
# → http://localhost:3001
```

---

## Default Super Admin Login

```
Email:    admin@platform.com
Password: Admin@123456
```
Change this immediately after first login.

---

## User Roles

| Role          | What they can do                              |
|---------------|-----------------------------------------------|
| super_admin   | Manage all companies, global dashboard        |
| company_admin | Manage staff, full access to own company      |
| manager       | Approve/reject applications, reports          |
| officer       | Review applications, request more info        |
| viewer        | Read-only access to applications and reports  |
| customer      | Register, apply, upload docs, track status    |

---

## Application Status Flow

```
draft → submitted → under_review → approved
                              ↘ rejected
                              ↘ more_information_required → submitted
```

---

## API Endpoints

### Control API (port 4000)
```
POST   /api/auth/login
GET    /api/auth/me
POST   /api/companies
GET    /api/companies
GET    /api/companies/:id
PATCH  /api/companies/:id
POST   /api/companies/:id/suspend
POST   /api/companies/:id/resume
GET    /api/dashboard/global
GET    /api/dashboard/companies
POST   /api/dashboard/metrics/:companyId
GET    /api/audit
GET    /health
```

### Company API (port 5001–5004)
```
POST   /api/auth/register        ← customer self-registration
POST   /api/auth/login           ← customer or staff login
GET    /api/auth/me
GET    /api/users                ← staff only
POST   /api/users                ← company_admin only
PATCH  /api/users/:id            ← company_admin only
GET    /api/applications
POST   /api/applications
PUT    /api/applications/:id
POST   /api/applications/:id/submit
GET    /api/applications/:id
POST   /api/applications/:id/decision
POST   /api/documents/:applicationId
GET    /api/documents/:applicationId/:documentId
GET    /api/reports/summary
GET    /api/reports/applications
GET    /api/audit                ← company_admin only
GET    /health
```

---

## Adding Company 5

1. Copy `.env.company1` → `.env.company5`, update port, COMPANY_ID, DB creds
2. Add company 5 DB: edit `setup-all-companies.js`, add the entry, re-run
3. Run `node migrate-all.js` (idempotent, skips existing)
4. Start: `node -r dotenv/config src/index.js dotenv_config_path=.env.company5`
5. Register in Super Admin portal → Companies → New Company

Existing companies are not touched.

---

## Security Notes

- Each company has its own `JWT_SECRET` — tokens are not cross-company valid
- The tenant middleware rejects any token whose `company_id` doesn't match the server's own `COMPANY_ID` env var
- Uploads stored outside web root, served only through authenticated endpoints
- Super Admin has a separate JWT secret entirely
- All passwords hashed with bcrypt (cost 12)
