# Indi Rupee - Quick Visual Guide

## Three-Role System at a Glance

```
┌─────────────────────────────────────────────────────────┐
│         🔴 SUPER ADMIN (Indi Rupee)                    │
│   Port: 3000 | DB: control_db                           │
│   • Manage corporate companies                          │
│   • View platform analytics                             │
│   • Approve/suspend companies                           │
│   Login: admin@indi-rupee.com / Indi@123456             │
└─────────────────────────────────────────────────────────┘
                          ↕
              Control API (Port 4000)
                          ↕
        ┌────────────────────────────────────┐
        │   Company 1 | Company 2 | ... Co N │
        │   co1_db    | co2_db    | ...      │
        └────────────────────────────────────┘
                          ↕
┌─────────────────────────────────────────────────────────┐
│    🟠 CORPORATE ADMIN           🟡 EMPLOYEE             │
│    (Company HR Managers)        (Loan Applicants)       │
│                                                          │
│    Port: 3001 | role: 'corporate_admin'                 │
│    • Create employees           Port: 3001 | role: 'employee'
│    • Approve loans              • Self-register          │
│    • View company reports       • Apply for loans        │
│    • Bulk import employees      • Upload documents       │
│                                 • Track status           │
│    hr@acme.com / Acme@123456    Self-register or invite │
└─────────────────────────────────────────────────────────┘
```

---

## Database Tables (Simplified)

```
┌──────────────────────────────────────────────────┐
│ CONTROL DATABASE (control_db)                    │
├──────────────────────────────────────────────────┤
│ • companies          (registered partners)       │
│ • super_admins       (Indi Rupee team)           │
│ • audit_logs         (global activity)           │
└──────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────┐
│ COMPANY DATABASE (co1_db, co2_db, etc)           │
├──────────────────────────────────────────────────┤
│ users                                            │
│   ├─ corporate_admin (HR managers)               │
│   └─ employee        (loan applicants)           │
│                                                   │
│ loans                                            │
│   ├─ draft                                       │
│   ├─ submitted                                   │
│   ├─ approved → disbursed                        │
│   └─ rejected                                    │
│                                                   │
│ documents                                        │
│   ├─ gov_id                                      │
│   ├─ salary_slip                                 │
│   ├─ employment_letter                           │
│   ├─ bank_statement                              │
│   └─ other                                       │
│                                                   │
│ loan_status_history  (audit trail)               │
│ audit_logs           (company activity)          │
└──────────────────────────────────────────────────┘
```

---

## Login Flows

### 1️⃣ Super Admin Login
```
1. Go to http://localhost:3000
2. Email: admin@indi-rupee.com
3. Password: Indi@123456
4. See: All companies, global dashboard
```

### 2️⃣ Corporate Admin Login
```
1. Go to http://localhost:3001
2. Email: hr@acme.com (or any company)
3. Password: Acme@123456
4. See: Only their company data
5. Can: Create employees, approve loans, view reports
```

### 3️⃣ Employee Login
```
1. Go to http://localhost:3001
2. Click: "Register as Employee"
3. Email: any_email@example.com
4. Password: any_password (min 8 chars)
5. See: Only their own loans
6. Can: Apply, upload docs, track status
```

---

## Loan Application Flow

```
┌─────────────────────────────────────────────────┐
│ EMPLOYEE                                         │
├─────────────────────────────────────────────────┤
│ 1. Clicks "Apply for Loan"                       │
│ 2. Fills form (amount, term)                     │
│ 3. Status: DRAFT (can edit)                      │
│ 4. Clicks "Submit"                               │
│ 5. Status: SUBMITTED                             │
│ └─ Corporate Admin now sees it                   │
└─────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────┐
│ CORPORATE ADMIN                                  │
├─────────────────────────────────────────────────┤
│ 1. Reviews loan application                      │
│ 2. Sees: Employee name, amount, documents        │
│ 3. Clicks: APPROVE or REJECT                     │
│ 4. If APPROVE:                                   │
│    - Status: APPROVED                            │
│    - Can set: Amount, term, interest rate        │
│    - Click: DISBURSE                             │
│    - Status: DISBURSED                           │
│ 5. If REJECT:                                    │
│    - Status: REJECTED                            │
│    - Employee sees reason                        │
└─────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────┐
│ EMPLOYEE                                         │
├─────────────────────────────────────────────────┤
│ • Sees status update (APPROVED / REJECTED)       │
│ • If APPROVED: Sees loan terms & amount          │
│ • If REJECTED: Can apply again                   │
└─────────────────────────────────────────────────┘
```

---

## API Endpoints (Simple)

### Super Admin (Control API - Port 4000)
```
POST   /api/auth/login
GET    /api/companies
POST   /api/companies               (register new company)
PATCH  /api/companies/:id           (update company)
POST   /api/companies/:id/suspend   (suspend company)
GET    /api/dashboard/global        (metrics)
GET    /api/audit                   (audit logs)
```

### Company API (Port 5001-5004)

**Authentication:**
```
POST   /api/auth/register    (employee signup)
POST   /api/auth/login       (anyone login)
GET    /api/auth/me          (my profile)
```

**Employees:**
```
POST   /api/loans              (apply for loan)
GET    /api/loans              (my loans)
GET    /api/loans/:id          (loan details)
POST   /api/loans/:id/documents (upload docs)
GET    /api/loans/:id/documents (my docs)
```

**Corporate Admins Only:**
```
POST   /api/employees                (create employee)
GET    /api/employees                (list all)
GET    /api/loans?status=submitted    (pending approvals)
PATCH  /api/loans/:id                (approve/reject)
GET    /api/reports/summary          (company stats)
```

---

## Environment Setup

### Control API (.env)
```
PORT=4000
DATABASE_URL=postgresql://user:pass@localhost/control_db
JWT_SECRET=super-admin-secret-key
NODE_ENV=development
```

### Company API (.env.company1)
```
PORT=5001
COMPANY_ID=co1
COMPANY_NAME=Acme Corp
DATABASE_URL=postgresql://user:pass@localhost/co1_db
JWT_SECRET=company-1-secret-key
NODE_ENV=development
```

---

## Data Isolation (Security)

```
✅ Each company is completely separate
✅ Token from Company 1 → REJECTED by Company 2
✅ Super Admin cannot see employee data (per-company isolation)
✅ Employees cannot see other employees' data
✅ company_id from JWT must match server's COMPANY_ID env var

Example:
- Company 1 has 1000 employees
- Company 2 has 500 employees
- They CANNOT see each other's data
- Even if they both use http://localhost:3001
- API routes Company 1 requests to co1_db only
- API routes Company 2 requests to co2_db only
```

---

## Commands to Remember

```bash
# Start Control API
cd control-api && npm run dev

# Start Company APIs (each in new terminal)
cd company-api && npm run dev:co1
cd company-api && npm run dev:co2
cd company-api && npm run dev:co3
cd company-api && npm run dev:co4

# Start Control Web
cd control-web && npm run dev   # Port 3000

# Start Company Web
cd company-web && npm run dev   # Port 3001
```

---

## That's It! 🎉

**You now have:**
- ✅ Simple 3-tier role system
- ✅ Clear data isolation
- ✅ Straightforward loan workflow
- ✅ Easy to understand and maintain
- ✅ Production-ready security

