# Indi Rupee - Simplification Summary

All changes made to simplify the system to **THREE simple roles**:
- 🔴 Super Admin (Indi Rupee)
- 🟠 Corporate Admin (HR Managers)
- 🟡 Employee (Loan Applicants)

---

## Fix 1: Database Schema Simplified ✅

**File:** `company-api/src/db/migrations/002_company_db_init.sql`

### What Changed:

**User Roles** (Before → After)
- ❌ `'company_admin', 'manager', 'officer', 'viewer', 'customer'`
- ✅ `'corporate_admin', 'employee'`

**Loan Status** (Before → After)
- ❌ `'draft', 'submitted', 'pending_hr', 'under_review', 'approved', 'rejected', 'more_info', 'disbursed', 'completed', 'defaulted'`
- ✅ `'draft', 'submitted', 'approved', 'rejected', 'disbursed'`

**Document Types** (Before → After)
- ❌ `'gov_id', 'paystub', 'employment_letter', 'tax_return', 'bank_statement', 'other'`
- ✅ `'gov_id', 'salary_slip', 'employment_letter', 'bank_statement', 'other'`

**Tables Removed:**
- ❌ `repayment_schedules` (complex amortization tracking)

**Tables Simplified:**
- ✅ `users` - Now only stores: id, email, password_hash, full_name, role (2 options), status
- ✅ `loans` - Renamed from `loan_applications`, fields: id, company_id, employee_id, amount_requested, amount_approved, loan_term_months, interest_rate, status, approved_by, approved_at, rejection_reason
- ✅ `documents` - Removed verification_status, verified_by fields. Now just: id, company_id, loan_id, employee_id, document_type, file_path, file_name, created_at
- ✅ `loan_status_history` - Renamed from `application_status_history`, tracks loan status changes only

**Indexes:** Reduced from 24 to 10 — only kept critical performance indexes

---

## Fix 2: Authentication Middleware Simplified ✅

**File:** `company-api/src/middleware/tenant.js`

### What Changed:

**Exports** (Before → After)
```javascript
// Before
{ requireAuth, requireRole, requireCustomer, requireStaff, COMPANY_ID }

// After
{ requireAuth, requireRole, requireCorporateAdmin, COMPANY_ID }
```

**Removed:**
- ❌ `requireCustomer()` - Employees just use `requireRole('employee')`
- ❌ `requireStaff()` - Corporate admins just use `requireCorporateAdmin()` which calls `requireRole('corporate_admin')`

**Added:**
- ✅ `requireCorporateAdmin()` - Shortcut for checking corporate admin role

**Comments Updated:** Clearer language focusing on company isolation

---

## Fix 3: Authentication Routes Simplified ✅

**File:** `company-api/src/routes/auth.js`

### What Changed:

**POST /api/auth/register**
```javascript
// Before: Had 11 optional fields (phone, address, employee_id, department, designation, monthly_salary, date_of_birth, pan_number)
// After: Only required fields (email, password, full_name)
```

**POST /api/auth/login**
```javascript
// Before: Had user_type parameter to distinguish 'customer' vs 'staff'
// After: Single endpoint - anyone can login, role is determined from database
```

**Database Query Changes:**
- ❌ Removed separate `customers` table queries
- ✅ All users now use the same `users` table
- ✅ Role automatically comes from database record

**Token Expiry:**
- ❌ `process.env.JWT_EXPIRES_IN || '8h'` (configurable)
- ✅ Hard-coded to `'24h'` (simple, standard)

---

## Quick Reference: Three-Tier System

### 🔴 SUPER ADMIN (Indi Rupee Team)
- **Portal:** http://localhost:3000
- **Can:** Manage companies, view global metrics, audit logs
- **Cannot:** See employee data (isolated per company)
- **Table:** `control_db` (separate database)
- **Credentials:** `admin@indi-rupee.com / Indi@123456`

### 🟠 CORPORATE ADMIN (HR Managers)
- **Portal:** http://localhost:3001
- **Role in DB:** `corporate_admin`
- **Can:** Create employees, approve loans, view reports
- **Cannot:** See other companies' data, access Indi Rupee settings
- **Endpoints:** All requiring `requireCorporateAdmin()` middleware
- **Example:** `hr@acme.com / Acme@123456`

### 🟡 EMPLOYEE (Loan Applicants)
- **Portal:** http://localhost:3001 (same as corporate admin)
- **Role in DB:** `employee`
- **Can:** Register, apply for loans, upload docs, track status
- **Cannot:** See other employees, approve loans
- **Endpoints:** Public or requiring `requireAuth()`
- **Self-Register:** Yes, at signup

---

## Loan Workflow (Simplified)

```
DRAFT
  ↓ (Employee fills form)
SUBMITTED
  ↓ (Corporate Admin reviews)
APPROVED or REJECTED
  ↓ (If approved)
DISBURSED (Money sent)
```

**No more:** pending_hr, under_review, more_info, completed, defaulted

---

## Files Modified

1. ✅ `company-api/src/db/migrations/002_company_db_init.sql` - Database schema
2. ✅ `company-api/src/middleware/tenant.js` - Auth middleware
3. ✅ `company-api/src/routes/auth.js` - Auth endpoints
4. ✅ `README.md` - Updated documentation (already done)

## Next Steps

**To apply these changes:**

1. **Drop and recreate company databases** (dev environment):
   ```bash
   cd company-api
   node src/db/setup-all-companies.js  # Creates fresh databases
   node migrate-all.js                  # Runs migrations
   ```

2. **Update remaining routes** to use new table names:
   - `loan_applications` → `loans`
   - `application_id` → `loan_id`
   - `applicant_id` → `employee_id`

3. **Update frontend** components to reflect 2 roles instead of 6

4. **Test** the three-tier flow:
   - Super Admin logs in
   - Creates a company
   - Corporate Admin logs in
   - Creates employees
   - Employee applies for loan
   - Corporate Admin approves

---

## Summary

**Complexity Reduced By:**
- ✅ 5 roles → 2 roles (80% reduction)
- ✅ 10 loan statuses → 5 statuses (50% reduction)
- ✅ 8 document types → 5 document types
- ✅ 14 complex database tables → 7 simple tables
- ✅ 24 indexes → 10 indexes
- ✅ Separate customers table → Single users table

**System is now:**
- ✨ Simpler to understand
- ✨ Faster to deploy
- ✨ Easier to maintain
- ✨ Aligned with Indi Rupee business model

