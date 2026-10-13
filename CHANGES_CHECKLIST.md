# Implementation Checklist - Indi Rupee Simplification

Track progress of changes needed to fully implement the simplified system.

---

## ✅ COMPLETED CHANGES

### 1. Database Schema
- ✅ **File:** `company-api/src/db/migrations/002_company_db_init.sql`
- ✅ Updated user roles: `'corporate_admin', 'employee'`
- ✅ Updated loan statuses: `'draft', 'submitted', 'approved', 'rejected', 'disbursed'`
- ✅ Simplified users table (removed extra fields)
- ✅ Renamed loan_applications → loans
- ✅ Simplified documents table
- ✅ Renamed application_status_history → loan_status_history
- ✅ Removed repayment_schedules table

### 2. Authentication Middleware
- ✅ **File:** `company-api/src/middleware/tenant.js`
- ✅ Simplified exports: removed `requireCustomer`, `requireStaff`
- ✅ Added `requireCorporateAdmin()` shortcut
- ✅ Updated comments for clarity

### 3. Authentication Routes
- ✅ **File:** `company-api/src/routes/auth.js`
- ✅ Simplified `/api/auth/register` (only 3 required fields)
- ✅ Removed separate customer/staff login branches
- ✅ Single users table for all users
- ✅ Simplified `/api/auth/me` endpoint
- ✅ Removed 11 optional profile fields

### 4. Documentation
- ✅ **File:** `README.md`
- ✅ Rebranded to "Indi Rupee"
- ✅ Three-tier system explained
- ✅ Updated default credentials
- ✅ Simplified API endpoints documentation

### 5. Reference Guides
- ✅ **File:** `SIMPLIFICATION_SUMMARY.md` - What changed and why
- ✅ **File:** `INDI_RUPEE_QUICK_GUIDE.md` - Visual guide for users
- ✅ **File:** `CHANGES_CHECKLIST.md` - This file

---

## 🔄 TODO: REMAINING CHANGES

### Route Updates Needed

#### 1. Employees Route
- **File:** `company-api/src/routes/employees.js` (if exists) or CREATE NEW
- **Changes Needed:**
  - [ ] List employees: `GET /api/employees` (corporate_admin only)
  - [ ] Create employee: `POST /api/employees` (corporate_admin only)
  - [ ] Update employee: `PATCH /api/employees/:id` (corporate_admin only)
  - [ ] Use new users table (not separate customer table)

#### 2. Loans Route
- **File:** `company-api/src/routes/applications.js` → RENAME to `loans.js`
- **Changes Needed:**
  - [ ] Apply for loan: `POST /api/loans` (employee)
  - [ ] Get loans: `GET /api/loans` (both roles, filtered)
  - [ ] Get loan detail: `GET /api/loans/:id`
  - [ ] Approve loan: `POST /api/loans/:id/approve` (corporate_admin only)
  - [ ] Reject loan: `POST /api/loans/:id/reject` (corporate_admin only)
  - [ ] Update: `loan_applications` → `loans` table name
  - [ ] Update: `application_status` → `loan_status` enum
  - [ ] Update: `applicant_id` → `employee_id` column
  - [ ] Simplify status updates (5 statuses instead of 10)

#### 3. Documents Route
- **File:** `company-api/src/routes/documents.js`
- **Changes Needed:**
  - [ ] Upload: `POST /api/loans/:loanId/documents`
  - [ ] List: `GET /api/loans/:loanId/documents`
  - [ ] Download: `GET /api/loans/:loanId/documents/:docId`
  - [ ] Update: `application_id` → `loan_id`
  - [ ] Remove verification logic (simplify)

#### 4. Reports Route
- **File:** `company-api/src/routes/reports.js`
- **Changes Needed:**
  - [ ] Summary: `GET /api/reports/summary` (corporate_admin only)
  - [ ] Employees: `GET /api/reports/employees` (corporate_admin only)
  - [ ] Export: `GET /api/reports/export` (CSV export)
  - [ ] Update: Query `loans` instead of `loan_applications`

#### 5. Audit Route
- **File:** `company-api/src/routes/audit.js`
- **Changes Needed:**
  - [ ] Corporate admin can view company audit logs
  - [ ] Update queries to use new table names

### API Index File
- **File:** `company-api/src/index.js`
- **Changes Needed:**
  - [ ] Update route imports (if files renamed)
  - [ ] Add employees route if new
  - [ ] Add loans route (renamed from applications)

---

## 🎨 Frontend Changes Needed

### Company Web Portal (`company-web/src`)

#### Components to Update
- [ ] **Login Component** - Remove "user_type" dropdown (staff vs customer)
- [ ] **Dashboard** - Show "Loans" or "Manage Employees" based on role
- [ ] **Employee List** - Only visible to corporate_admin
- [ ] **Create Employee Form** - Only visible to corporate_admin
- [ ] **Apply Loan Form** - Simplify (remove extra fields)
- [ ] **Loan List** - Filter by user role
- [ ] **Loan Approval** - Only visible to corporate_admin

#### Pages to Update/Create
- [ ] **EmployeesPage.jsx** (or Dashboard for corporate_admin)
- [ ] **LoansPage.jsx** (instead of ApplicationsPage)
- [ ] **LoanDetailPage.jsx** (instead of ApplicationDetail)
- [ ] **MyProfilePage.jsx** (simplified)

#### Status Update
- [ ] Update UI to show only 5 statuses:
  ```
  DRAFT → SUBMITTED → APPROVED/REJECTED → DISBURSED
  ```

### Control Web Portal (`control-web/src`)
- [ ] No changes needed - already for super admin only

---

## 🗄️ Database Migration Steps

**For Development:**
```bash
# 1. Drop old databases
psql -U postgres -c "DROP DATABASE IF EXISTS co1_db, co2_db, co3_db, co4_db CASCADE;"

# 2. Run setup-all-companies.js
cd company-api
node src/db/setup-all-companies.js

# 3. Run migrations
node migrate-all.js

# 4. Seed demo data
node src/db/seed-demo.js
```

**Affected Files:**
- [ ] `company-api/src/db/setup-all-companies.js` - May need to update table drops
- [ ] `company-api/src/db/migrate.js` - Update to use new migration file
- [ ] `company-api/src/db/seed-demo.js` - Update to insert into correct tables

---

## 🧪 Testing Checklist

### Authentication
- [ ] Employee can self-register
- [ ] Corporate admin can create employees
- [ ] Login works for both roles
- [ ] JWT token contains correct company_id
- [ ] Token from different company rejected

### Loans (Employee Flow)
- [ ] Employee can create loan (DRAFT)
- [ ] Employee can edit loan while DRAFT
- [ ] Employee can submit loan (SUBMITTED)
- [ ] Employee cannot approve own loan
- [ ] Employee cannot see other employee loans

### Loans (Corporate Admin Flow)
- [ ] Corporate admin can see all SUBMITTED loans
- [ ] Corporate admin can approve loan (APPROVED)
- [ ] Corporate admin can set: amount, term, interest rate
- [ ] Corporate admin can disburse (DISBURSED)
- [ ] Corporate admin can reject (REJECTED)
- [ ] Can view all company loans (not other companies)

### Documents
- [ ] Employee can upload docs while in DRAFT/SUBMITTED
- [ ] Corporate admin can see uploaded docs
- [ ] Can download documents

### Reports
- [ ] Corporate admin can see company summary
- [ ] Corporate admin can export to CSV
- [ ] Reports show correct data

### Data Isolation
- [ ] Company 1 token rejected by Company 2 API
- [ ] Company 1 cannot see Company 2 data
- [ ] Audit logs company-specific

---

## 📝 Code Quality Checklist

- [ ] No console.log() in production code (dev mode OK)
- [ ] Error messages are user-friendly
- [ ] All new functions have comments
- [ ] No hardcoded values (use .env)
- [ ] SQL queries use parameterized queries (prevent SQL injection)
- [ ] Role checks on all protected endpoints
- [ ] Company_id checks on all data queries

---

## 🚀 Deployment Checklist

- [ ] All environment variables in .env files
- [ ] Database URLs correct
- [ ] JWT_SECRETs unique per company
- [ ] COMPANY_ID set correctly for each deployment
- [ ] Rate limiting configured
- [ ] CORS origins configured
- [ ] Error logging enabled
- [ ] Audit logging enabled
- [ ] Change default passwords after first login

---

## 📊 Progress Summary

| Component | Status | Estimated Effort |
|-----------|--------|------------------|
| Database Schema | ✅ Done | 30 min |
| Auth Middleware | ✅ Done | 15 min |
| Auth Routes | ✅ Done | 20 min |
| Employees Routes | 🔄 TODO | 45 min |
| Loans Routes | 🔄 TODO | 1 hour |
| Documents Routes | 🔄 TODO | 30 min |
| Reports Routes | 🔄 TODO | 30 min |
| Audit Routes | 🔄 TODO | 15 min |
| Frontend Updates | 🔄 TODO | 2-3 hours |
| Testing | 🔄 TODO | 1-2 hours |
| **Total Remaining** | | **~6-7 hours** |

---

## 🎯 Success Criteria

- ✅ All 3 roles working: Super Admin, Corporate Admin, Employee
- ✅ Data completely isolated per company
- ✅ Loan workflow: DRAFT → SUBMITTED → APPROVED/REJECTED → DISBURSED
- ✅ No cross-company data access
- ✅ All tests passing
- ✅ Documentation complete
- ✅ Application ready for production

---

**Last Updated:** October 2026
**Status:** In Progress ⏳

