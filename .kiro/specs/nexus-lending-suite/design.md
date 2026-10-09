# NEXUS LENDING SUITE - Technical Design

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    INTERNET (HTTPS)                         │
└────────────┬────────────────────────────────────────────────┘
             │
┌────────────▼────────────────────────────────────────────────┐
│              NGINX Reverse Proxy + SSL                      │
│  ┌─────────────────┬──────────────┬──────────────┬─────────┐ │
│  │ admin.*         │ company1.*   │ company2.*   │ co3/co4 │ │
│  └────────┬────────┴──────┬───────┴──────┬───────┴────┬────┘ │
└───────────┼────────────────┼──────────────┼────────────┼──────┘
            │                │              │            │
     ┌──────▼──────┐  ┌──────▼──────┐  ┌───▼────────┐  ┌───▼──────┐
     │ Control Web │  │ Company 1   │  │ Company 2  │  │ Co3 / Co4│
     │ (React)     │  │ Web (React) │  │ Web(React) │  │ Webs     │
     │ Port 3000   │  │ Port 3001   │  │ Port 3002  │  │ 3003/04  │
     └──────┬──────┘  └──────┬──────┘  └───┬────────┘  └───┬──────┘
            │                │              │            │
     ┌──────▼──────┐  ┌──────▼──────┐  ┌───▼────────┐  ┌───▼──────┐
     │Control API  │  │ Company 1   │  │ Company 2  │  │ Co3 / Co4│
     │(Express)    │  │ API (Expr)  │  │ API (Expr) │  │ APIs     │
     │Port 4000    │  │ Port 5001   │  │ Port 5002  │  │ 5003/04  │
     └──────┬──────┘  └──────┬──────┘  └───┬────────┘  └───┬──────┘
            │                │              │            │
     ┌──────▼──────────────────────────────────────────────▼──────┐
     │           PostgreSQL Databases (Isolated)                  │
     │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐  │
     │  │control_db│ │ co1_db   │ │ co2_db   │ │ co3_db/co4_db│ │
     │  │          │ │          │ │          │ │              │  │
     │  │control_  │ │co1_user  │ │co2_user  │ │ co3/co4_users│  │
     │  │user      │ │          │ │          │ │              │  │
     │  └──────────┘ └──────────┘ └──────────┘ └──────────────┘  │
     └─────────────────────────────────────────────────────────────┘

             ┌────────────────────────────────────────┐
             │  Observability (Outside Isolation)     │
             │ ┌──────────────────────────────────┐   │
             │ │ Prometheus (metrics scraping)    │   │
             │ │ ┌──────────────────────────────┐ │   │
             │ │ │ Grafana (dashboards)         │ │   │
             │ │ │ ┌──────────────────────────┐ │ │   │
             │ │ │ │ Slack Alerts             │ │ │   │
             │ │ │ └──────────────────────────┘ │ │   │
             │ │ └──────────────────────────────┘ │   │
             │ └──────────────────────────────────┘   │
             └────────────────────────────────────────┘
```

## Component Design

### Frontend Architecture

#### Control Web (Super Admin Portal)
**Location:** `/control-web`  
**Port:** 3000  
**Tech:** React + Vite + Tailwind CSS + Radix UI

**Key Pages:**
1. Dashboard (fleet metrics, company matrix)
2. Company Management (CRUD, suspend/resume)
3. Global Settings (policies, defaults)
4. Audit Logs (real-time stream)
5. Monitoring (Prometheus/Grafana embedded)

**Key Components:**
- Header: Multi-tenant switcher, command palette, health badges
- Company Matrix: Table with status, ports, migrations, actions
- Super Admin Banner: Amber/cyan "OVERRIDE ACTIVE" when impersonating
- Metrics: Portfolio balance, active loans, employee count, p95 latency

#### Company Web (HR Portal + Employee Desk)
**Location:** `/company-web`  
**Ports:** 3001 (Co1), 3002 (Co2), 3003 (Co3), 3004 (Co4)  
**Tech:** React + Vite + Tailwind CSS

**Key Pages:**
1. **For HR/Managers:**
   - Employer Facility Overview
   - Employee Loan Ledger (searchable, sortable)
   - Payroll Sync Widget
   - Policy Override Drawer

2. **For Employees/Customers:**
   - Application Dashboard
   - New Loan Application (4-step wizard)
   - Document Vault
   - Repayment Schedule
   - Status Tracker

**Key Components:**
- Loan Term Recalculator (live calculation)
- 4-Step Journey Tracker (visual progress)
- Document Upload (with verification badges)
- Amortization Schedule (bi-weekly breakdown)
- Status Timeline (history of changes)

### Backend Architecture

#### Control API (Super Admin Backend)
**Location:** `/control-api`  
**Port:** 4000  
**Database:** control_db  
**Tech:** Node.js + Express + PostgreSQL

**Key Routes:**
- POST /api/auth/login
- GET /api/companies
- POST /api/companies (provision new company)
- PATCH /api/companies/:id (edit company)
- POST /api/companies/:id/suspend
- POST /api/companies/:id/resume
- GET /api/dashboard/global
- GET /api/audit
- GET /health

**Key Features:**
- Company provisioning engine (creates databases, deploys APIs)
- Global audit logging
- Metrics aggregation
- Policy enforcement

#### Company API (Multi-Tenant Backend)
**Location:** `/company-api`  
**Ports:** 5001-5004 (one per company)  
**Databases:** co1_db - co4_db  
**Tech:** Node.js + Express + PostgreSQL

**Key Routes:**
- POST /api/auth/register (customer self-registration)
- POST /api/auth/login
- GET /api/users (staff only)
- POST /api/users (company_admin only)
- GET /api/applications
- POST /api/applications
- PUT /api/applications/:id
- POST /api/applications/:id/decision
- POST /api/documents/:applicationId
- GET /api/reports/summary
- GET /api/audit (company_admin only)
- GET /health

**Key Features:**
- Tenant middleware (validates company_id)
- JWT authentication
- File uploads (per-company storage)
- Audit logging (per-company)
- Rate limiting (per-company)

### Database Design

#### control_db (Super Admin)
```sql
CREATE TABLE tenants (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE,
  api_port INTEGER,
  db_name VARCHAR(100),
  jwt_secret_hash VARCHAR(255),
  facility_limit DECIMAL(15,2),
  status ENUM('active', 'suspended', 'inactive'),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE super_admins (
  id UUID PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  master_role VARCHAR(50) DEFAULT 'super_admin',
  totp_secret VARCHAR(255),
  created_at TIMESTAMP,
  last_login TIMESTAMP
);

CREATE TABLE global_audit_logs (
  id UUID PRIMARY KEY,
  actor_email VARCHAR(255),
  action VARCHAR(100),
  tenant_id UUID,
  ip_address VARCHAR(50),
  metadata_json JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);
```

#### co{N}_db (Company Databases)
```sql
CREATE TABLE users (
  id UUID PRIMARY KEY,
  company_id VARCHAR(50) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255),
  full_name VARCHAR(255),
  role ENUM('company_admin', 'manager', 'officer', 'viewer', 'customer'),
  department VARCHAR(100),
  employee_id VARCHAR(50),
  tenure_months INTEGER,
  gross_monthly_salary DECIMAL(12,2),
  status ENUM('active', 'inactive', 'suspended'),
  created_at TIMESTAMP,
  UNIQUE(company_id, email)
);

CREATE TABLE loan_applications (
  id UUID PRIMARY KEY,
  company_id VARCHAR(50) NOT NULL,
  applicant_id UUID NOT NULL REFERENCES users(id),
  requested_amount DECIMAL(12,2),
  approved_amount DECIMAL(12,2),
  interest_rate DECIMAL(5,3),
  term_months INTEGER,
  purpose VARCHAR(255),
  deduction_per_paycheck DECIMAL(10,2),
  status ENUM('draft', 'submitted', 'pending_hr', 'under_review', 'approved', 'rejected', 'more_info'),
  underwritten_by UUID REFERENCES users(id),
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);

CREATE TABLE documents (
  id UUID PRIMARY KEY,
  company_id VARCHAR(50) NOT NULL,
  application_id UUID REFERENCES loan_applications(id),
  document_type ENUM('gov_id', 'paystub', 'employment_letter', 'tax_return'),
  file_path VARCHAR(500),
  verification_status ENUM('pending', 'verified', 'rejected', 'admin_overridden'),
  verified_by UUID REFERENCES users(id),
  created_at TIMESTAMP
);

CREATE TABLE repayment_schedules (
  id UUID PRIMARY KEY,
  company_id VARCHAR(50) NOT NULL,
  application_id UUID REFERENCES loan_applications(id),
  cycle_number INTEGER,
  pay_date DATE,
  principal_amount DECIMAL(10,2),
  interest_amount DECIMAL(10,2),
  total_deduction DECIMAL(10,2),
  payment_status ENUM('scheduled', 'queued', 'settled', 'failed'),
  created_at TIMESTAMP
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY,
  company_id VARCHAR(50) NOT NULL,
  actor_id UUID REFERENCES users(id),
  action VARCHAR(100),
  resource_type VARCHAR(50),
  resource_id VARCHAR(100),
  changes_json JSONB,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);
```

## Security Design

### Isolation Layers

1. **Database Level**
   - Each company has own database (co1_db, co2_db, etc.)
   - Each company has own database user (co1_user, co2_user, etc.)
   - Database user has GRANT PRIVILEGES only to its database
   - PostgreSQL enforces isolation at OS level

2. **Application Level**
   - Tenant middleware validates company_id on every request
   - company_id read from server's .env (never from request)
   - All queries scoped to company_id
   - company_id in JWT token for verification

3. **API Level**
   - JWT token includes company_id claim
   - Token validated against server's COMPANY_ID
   - Mismatch = 401 Unauthorized
   - Token tampering detected by signature validation

4. **Frontend Level**
   - React app initialized with company name from .env
   - UI logic hides cross-company navigation
   - API calls always include company context

### Authentication & Authorization

- **Super Admin:** JWT signed by control-api with role='super_admin'
- **Company Admin:** JWT signed by company-api with role='company_admin'
- **Middleware:** Validates JWT signature, company_id, role
- **RBAC:** Role-based UI (hide unauthorized buttons)

### Encryption & Hashing

- **Passwords:** bcrypt with cost=12
- **JWT:** HS256 with 32+ character secret
- **Backups:** AES-256 encryption
- **Files:** Stored with permission-based access only

## Deployment Design

### Infrastructure

- **Server:** Linux (Ubuntu 22.04) with 8GB+ RAM, 100GB+ disk
- **Process Manager:** PM2 (auto-restart, auto-logs)
- **Reverse Proxy:** Nginx (SSL termination)
- **SSL:** Let's Encrypt with auto-renewal
- **Database:** PostgreSQL 14+ with separate user per company

### Monitoring & Observability

- **Metrics:** Prometheus scraping all APIs every 60s
- **Dashboards:** Grafana with per-company views
- **Alerts:** Slack notifications (down, high latency, high errors)
- **Logs:** Centralized logging with retention policy
- **Health Checks:** GET /health on all APIs

### Backup & Recovery

- **Frequency:** 4-hourly automated PostgreSQL dumps
- **Encryption:** AES-256 for all backups
- **Storage:** Off-site (AWS S3)
- **Retention:** 30-day rolling window
- **Testing:** Monthly restore test (restore co1 without affecting co2)
- **RTO:** < 1 hour, **RPO:** < 4 hours

## Development Workflow

1. **Local Development**
   - All 5 APIs running locally (control + 4 companies)
   - All 5 React apps running locally
   - All databases running locally
   - npm run dev starts everything

2. **Testing**
   - Unit tests for critical business logic
   - Integration tests for API endpoints
   - 17 isolation tests (CT-01 to CT-17) proving no data leaks
   - E2E tests for main workflows

3. **Production Deployment**
   - Infrastructure verification (VPS, PostgreSQL, ports)
   - Database provisioning (5 databases, 5 users)
   - SSL certificate generation (5 domains)
   - API deployment (all 5 APIs)
   - Frontend build & deployment (all 5 apps)
   - Security testing & hardening
   - Customer UAT & sign-off
   - Go-live with monitoring

## API Response Design

### Success Response
```json
{
  "status": "success",
  "data": { ... },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Error Response
```json
{
  "status": "error",
  "message": "Human-readable error",
  "code": "ERROR_CODE",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Health Check
```json
{
  "status": "ok",
  "database": "connected",
  "uptime": 3600
}
```

## Frontend State Management

- **React Query** for server state
- **Zustand** for UI state
- **Context API** for company context
- **localStorage** for preferences

## Performance Optimizations

- **Frontend:** Code splitting, lazy loading, image optimization
- **Backend:** Database indexing on company_id, caching with Redis (optional)
- **API:** Pagination for large datasets, batch operations
- **Database:** Connection pooling, prepared statements

