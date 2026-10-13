# Indi Rupee - Employee Loan Management Platform

**Indi Rupee** is a streamlined loan management platform where corporate companies partner with us to offer employee loans. Three simple roles: Super Admin (us), Corporate Admin (company HR), and Employee (loan applicants).

---

## How It Works

```
┌─────────────────────────────────────────────────────┐
│         INDI RUPEE SUPER ADMIN (Port 3000)          │
│   • Manage corporate partner companies              │
│   • View platform analytics & audit logs            │
│   • Approve/Reject company partnerships             │
└─────────────────────────────────────────────────────┘
                           ↕
                  Control API (Port 4000)
                  PostgreSQL: control_db
                           
                    (Isolated per Company)
                           
┌─────────────────────────────────────────────────────┐
│  CORPORATE ADMIN PORTAL (Port 3001)                 │
│  Example: Acme Corp, TechFlow, GlobalTrade         │
│   • Manage employee accounts (create/invite)        │
│   • Approve employee loan requests                  │
│   • View company reports & analytics                │
│   • Upload/manage employee data                     │
└─────────────────────────────────────────────────────┘
                           ↕
              Company API (Port 5001+)
            PostgreSQL: co1_db, co2_db, etc.

                           ↓

┌─────────────────────────────────────────────────────┐
│  EMPLOYEE LOAN APP (Port 3001)                      │
│   • Register or login                               │
│   • Apply for loans                                 │
│   • Upload documents (ID, salary slip, etc.)        │
│   • Track application status                        │
│   • View approved loans & repayment schedule        │
└─────────────────────────────────────────────────────┘
```

**Complete Isolation:** Each corporate company has its own:
- Database instance
- API server
- Employee data
- Loan records

Companies cannot see each other's data. Tokens are never cross-company valid.

---

## Tech Stack

| Component | Technology         |
|-----------|-------------------|
| Frontend  | React.js + Vite   |
| Backend   | Node.js + Express |
| Database  | PostgreSQL        |
| Auth      | JWT + bcrypt      |
| Storage   | Local filesystem  |

---

## Project Structure

```
loan-platform/
├── control-api/        ← Indi Rupee backend (Port 4000)
├── control-web/        ← Indi Rupee admin portal (Port 3000)
├── company-api/        ← Corporate company backend (1 per company)
└── company-web/        ← Employee loan app (shared, multi-company)
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL running locally
- npm or yarn

### 1. Database Setup

```bash
# Create Indi Rupee control database
cd control-api
cp .env.example .env
node src/db/setup.js          # Creates control_db
node src/db/migrate.js        # Sets up tables
node src/db/seed.js           # Creates first super admin
```

```bash
# Create corporate company databases
cd ../company-api
node src/db/setup-all-companies.js    # Creates co1_db, co2_db, co3_db, co4_db
node migrate-all.js                    # Runs all migrations
```

### 2. Start Indi Rupee Backend

```bash
cd control-api
npm run dev
# Running on http://localhost:4000
```

### 3. Start Corporate Company APIs

```bash
cd company-api
# Terminal 1
npm run dev:co1    # Port 5001 - Acme Corp

# Terminal 2
npm run dev:co2    # Port 5002 - TechFlow

# Terminal 3
npm run dev:co3    # Port 5003 - GlobalTrade

# Terminal 4
npm run dev:co4    # Port 5004 - StartupHub
```

### 4. Start Indi Rupee Admin Portal

```bash
cd control-web
npm run dev
# http://localhost:3000
# Login → admin@indi-rupee.com / Indi@123456
```

### 5. Start Employee Loan App

```bash
cd company-web
# .env is pre-configured to connect to company APIs
npm run dev
# http://localhost:3001
# Employees and Corporate Admins login here
```

**That's it!** All four companies are now running.

---

## Default Login Credentials

### Indi Rupee Super Admin
```
Email:    admin@indi-rupee.com
Password: Indi@123456
```
**Portal:** http://localhost:3000

### Corporate Admin (Example Companies)

| Company | Email | Password | Portal |
|---------|-------|----------|--------|
| Acme Corp | hr@acme.com | Acme@123456 | http://localhost:3001 |
| TechFlow | hr@techflow.com | TechFlow@123456 | http://localhost:3001 |
| GlobalTrade | hr@globaltrade.com | Global@123456 | http://localhost:3001 |
| StartupHub | hr@startuphub.com | Startup@123456 | http://localhost:3001 |

### Employee (Sample)
Employees can self-register at http://localhost:3001 or be invited by their Corporate Admin.

**⚠️ Change all default passwords after first login.**

---

## Three Roles Explained

### 🔴 Super Admin (Indi Rupee Team)
**Who:** Indi Rupee leadership and operations  
**Portal:** http://localhost:3000  
**Can Do:**
- Register new corporate partner companies
- Approve/suspend/resume company partnerships
- View company performance metrics
- Access platform-wide audit logs
- Manage super admin accounts

**Cannot Do:** See employee personal data or loan details (company-level isolation)

---

### 🟠 Corporate Admin (HR/Manager at Partner Company)
**Who:** HR managers, company admins at partner organizations  
**Portal:** http://localhost:3001 (company-specific)  
**Can Do:**
- Create employee accounts (manual or bulk import)
- Send invitations to employees
- Review and approve employee loan applications
- View company reports (loan trends, employee stats)
- Update employee information
- Download reports and export data

**Cannot Do:** See other companies' data, access Indi Rupee platform settings

---

### 🟡 Employee (Loan Applicant)
**Who:** Employees of partner companies  
**Portal:** http://localhost:3001 (same as corporate admin)  
**Can Do:**
- Register themselves (self-signup)
- Login and manage profile
- Apply for loans
- Upload required documents
- Track application status in real-time
- View loan terms and repayment schedule
- Access loan history

**Cannot Do:** See other employees' data, approve loans, access company reports

---

## Simplified Loan Status Flow

```
DRAFT (Applicant filling form)
   ↓
SUBMITTED (Ready for review)
   ↓
APPROVED → DISBURSED (Money sent to account)
   ↓
REJECTED (With reason)
```

No complex workflows. Clear and simple.

---

## API Endpoints

### Indi Rupee Control API (Port 4000)
**Super Admin Only**

```
POST   /api/auth/login                    ← Super admin login
GET    /api/auth/me                       ← Get profile
POST   /api/companies                     ← Register new partner company
GET    /api/companies                     ← List all partner companies
GET    /api/companies/:id                 ← Company details
PATCH  /api/companies/:id                 ← Update company info
POST   /api/companies/:id/suspend         ← Suspend company
POST   /api/companies/:id/resume          ← Resume company
GET    /api/dashboard/global              ← Platform-wide metrics
GET    /api/audit                         ← Audit logs
GET    /health                            ← Health check
```

### Corporate Company API (Port 5001–5004)
**Corporate Admin & Employees**

```
Authentication:
POST   /api/auth/register                 ← Employee self-register or Corporate Admin invite
POST   /api/auth/login                    ← Login (employee or corporate admin)
GET    /api/auth/me                       ← Get current user

Employee Management (Corporate Admin only):
GET    /api/employees                     ← List employees
POST   /api/employees                     ← Add new employee
PATCH  /api/employees/:id                 ← Update employee
POST   /api/employees/bulk-upload         ← Bulk import employees

Loan Applications:
POST   /api/loans/apply                   ← Employee: Submit loan application
GET    /api/loans                         ← Get user's loans
GET    /api/loans/:id                     ← Get loan details
PATCH  /api/loans/:id                     ← Update application status (Corporate Admin)
POST   /api/loans/:id/approve             ← Approve loan (Corporate Admin)
POST   /api/loans/:id/reject              ← Reject loan (Corporate Admin)

Documents:
POST   /api/loans/:loanId/documents       ← Upload document (ID, salary slip, etc.)
GET    /api/loans/:loanId/documents       ← View uploaded documents
GET    /loans/:loanId/documents/:docId    ← Download document

Reports (Corporate Admin only):
GET    /api/reports/summary               ← Company loan stats
GET    /api/reports/employees             ← Employee details report
GET    /api/reports/export                ← Export to CSV

Other:
GET    /api/health                        ← Health check
```

---

## Adding New Corporate Partners

### Step 1: Create Environment File
```bash
cd company-api
cp .env.company1 .env.company5

# Edit .env.company5:
PORT=5005
COMPANY_ID=co5
COMPANY_NAME="YourCompany Inc"
DATABASE_URL="postgresql://user:pass@localhost:5432/co5_db"
JWT_SECRET="your-unique-secret-key"
```

### Step 2: Create Database
```bash
# PostgreSQL shell:
CREATE DATABASE co5_db;
```

### Step 3: Run Migrations
```bash
npm run migrate:company5
```

### Step 4: Start Company API
```bash
npm run dev:co5    # Runs on port 5005
```

### Step 5: Register in Indi Rupee Control Panel
- Login to http://localhost:3000
- Go to Companies → Add New Company
- Fill in company details
- Company is now live!

Company 5 is completely isolated. Other companies won't see its data.

---

## Security & Isolation

### Data Isolation
- Each corporate company has a **separate PostgreSQL database**
- No cross-company data sharing
- Tokens issued by one company's API are rejected by another company's API
- The `company_id` is read from the server's `.env` — never from the request

### Authentication
- **Super Admin:** Single JWT secret for Indi Rupee control panel
- **Corporate Admin & Employees:** Each company has its own JWT secret
- Passwords hashed with bcrypt (cost 12)
- Session tokens expire after 24 hours (configurable)

### Authorization
- **Role-based access control:** Super Admin > Corporate Admin > Employee
- Middleware enforces company isolation at every API endpoint
- Sensitive routes require matching `company_id` in token and server `.env`
- File uploads stored outside web root, served only through authenticated endpoints

### Audit
- All actions logged with timestamp, user, company, and action type
- Super admin can view platform-wide audit logs
- Corporate admins can view company-specific audit logs

---

## Development Notes

### Database Schema
- Control DB: companies, super_admins, audit_logs
- Company DB: employees, loans, documents, audit_logs

### Environment Variables
Each service has a `.env` file. Key variables:

**control-api .env:**
```
PORT=4000
DATABASE_URL=postgresql://user:pass@localhost:5432/control_db
JWT_SECRET=super-admin-secret-key
NODE_ENV=development
```

**company-api .env.company1:**
```
PORT=5001
COMPANY_ID=co1
COMPANY_NAME=Acme Corp
DATABASE_URL=postgresql://user:pass@localhost:5432/co1_db
JWT_SECRET=company-1-secret-key
NODE_ENV=development
```

### Troubleshooting

**Port already in use?**
```bash
# Windows
netstat -ano | findstr ":3000"
taskkill /PID <PID> /F

# macOS/Linux
lsof -i :3000
kill -9 <PID>
```

**Database connection error?**
```bash
# Check PostgreSQL is running
psql -U postgres -c "SELECT 1"

# Verify DATABASE_URL in .env
# Format: postgresql://user:password@localhost:5432/database_name
```

**JWT token errors?**
- Ensure each company API has a unique JWT_SECRET in its .env
- Ensure JWT_SECRET matches between .env and actual usage
- Clear browser cookies and login again
