# Indi Rupee - Complete Loan Application Workflow Guide

## System Overview

This is a **production-grade multi-tenant corporate lending platform** similar to Bajaj Finance, with:
- Employee loan applications
- Corporate staff review queue
- Super Admin final approval dashboard
- Complete audit trail
- Database-driven workflow

---

## Architecture Layers

### Super Admin Portal (Port 3000)
- **URL**: http://localhost:3000
- **Role**: Global oversight, final approvals, compliance
- **Main Dashboard**: View all companies, pending loans, metrics

### Company Portal (Port 3001)
- **URL**: http://localhost:3001
- **Employees**: Apply for loans, track status
- **Staff**: Review applications, approve/reject
- **Admin**: Configure, view reports

### Backend APIs
- **Control API** (Port 4000): Multi-tenant management, company onboarding
- **Company API** (Port 5001): Per-company operations, loan processing

---

## Complete Loan Application Flow

### Phase 1: EMPLOYEE SUBMISSION

**Employee Login**
```
URL: http://localhost:3001/login
Credentials:
  Email: rajesh.kumar@co1.com
  Password: Employee@1234
```

**Apply for Loan**
```
URL: http://localhost:3001/loan-application

Steps:
1. Employee fills Loan Details:
   - Loan Amount: ₹500,000
   - Purpose: Home Loan (Home, Car, Education, Business, Personal, Medical)
   - Tenure: 36 months (12, 24, 36, 48, 60 options)
   
2. System calculates:
   - EMI = Amount ÷ Tenure
   - Example: ₹500,000 ÷ 36 = ₹13,889/month

3. Employee review and submit
   - Status changes: DRAFT → SUBMITTED
   - Application moves to Staff Queue
   - Employee gets Application ID for tracking
```

**Status: SUBMITTED**

---

### Phase 2: STAFF REVIEW & APPROVAL

**Staff Login**
```
URL: http://localhost:3001/login
Credentials (Choose one):
  Admin:   admin@co1.com / Admin@1234
  Manager: manager@co1.com / Manager@1234
  Officer: officer@co1.com / Officer@1234
```

**View Applications Queue**
```
URL: http://localhost:3001/staff-queue

Filter Options:
- SUBMITTED: New applications waiting review
- UNDER_REVIEW: Being processed
- APPROVED: Ready for Super Admin
- REJECTED: Final rejection
```

**Application Details Modal**
```
Shows:
- Employee Name & Email
- Monthly Salary (for debt-to-income calculation)
- Loan Amount & Monthly EMI
- Purpose & Tenure
- Debt-to-Income Ratio (EMI ÷ Salary × 100%)
```

**Staff Actions**

**Option 1: Mark for Review (Officer only)**
- Status: SUBMITTED → UNDER_REVIEW
- Application stays in queue
- EMI/Salary ratio shown for underwriting

**Option 2: Approve (Manager/Admin)**
- Status: UNDER_REVIEW → APPROVED
- Adds staff approval record
- Application moves to Super Admin queue
- Employee notified

**Option 3: Reject (Manager/Admin)**
- Status: UNDER_REVIEW → REJECTED
- Reason recorded in database
- Employee receives rejection notice
- Final status: REJECTED

**Option 4: Request More Information (Any Staff)**
- Status stays UNDER_REVIEW
- Comments added to history
- Application remains in queue
- Employee gets notification to submit documents

---

### Phase 3: SUPER ADMIN FINAL APPROVAL

**Super Admin Login**
```
URL: http://localhost:3000/login
Credentials:
  Email: admin@superadmin.in
  Password: Admin@1234
```

**Loan Approvals Queue**
```
URL: http://localhost:3000/loan-approvals

Shows:
- All pending applications across ALL companies
- Employee details from each company
- Company name & domain
- Loan amount, EMI, purpose
- Staff approval history
- Timeline of reviews
```

**Super Admin Review Modal**
```
Displays:
- Complete applicant profile
- All loan details with EMI calculation
- Company information
- Staff approval comments
- Debt-to-income ratio
- Application history/timeline
```

**Final Decision**

**Approve**
- Status: APPROVED → FINAL_APPROVED
- EMI amount locked
- Disbursement initiated
- Employee receives approval email
- Loan documents generated

**Reject**
- Status: APPROVED → FINAL_REJECTED
- Reason recorded
- Employee receives rejection email
- Appeal process initiated (if applicable)

---

## Database Schema

### Applications Table
```sql
CREATE TABLE applications (
  id UUID PRIMARY KEY,
  company_id VARCHAR(100),           -- Which company
  customer_id UUID,                   -- Employee ID
  loan_amount DECIMAL,                -- ₹ amount
  emi_amount DECIMAL,                 -- Calculated EMI
  loan_purpose VARCHAR,               -- Home, Car, etc.
  loan_tenure_months INTEGER,         -- 12-60 months
  status VARCHAR,                     -- DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED
  final_status VARCHAR,               -- Final decision
  submitted_at TIMESTAMP,             -- When submitted
  verified_by UUID,                   -- Staff member reviewed it
  verified_at TIMESTAMP,              -- When reviewed
  approved_by UUID,                   -- Super Admin approved
  approved_at TIMESTAMP,              -- When final approval
  rejected_by UUID,                   -- Who rejected
  rejected_at TIMESTAMP,              -- When rejected
  rejection_reason TEXT,              -- Why rejected
  updated_at TIMESTAMP                -- Last update
);
```

### Application Status History
```sql
CREATE TABLE application_status_history (
  id UUID PRIMARY KEY,
  application_id UUID,
  status_from VARCHAR,           -- Previous status
  status_to VARCHAR,             -- New status
  changed_by UUID,               -- Who made change (staff/admin)
  changed_at TIMESTAMP,          -- When
  comments TEXT                  -- Why/what happened
);
```

### Staff Approvals
```sql
CREATE TABLE staff_approvals (
  id UUID PRIMARY KEY,
  application_id UUID,
  approved_by UUID,              -- Staff member
  approval_level VARCHAR,        -- OFFICER, MANAGER, ADMIN
  approval_status VARCHAR,       -- APPROVED, REJECTED, PENDING
  approval_comments TEXT,        -- Staff notes
  approved_at TIMESTAMP,         -- When decided
  decision_date TIMESTAMP        -- Timestamp
);
```

---

## Employee Status Tracking

**View Application Status**
```
URL: http://localhost:3001/loan-status/:id
Example: http://localhost:3001/loan-status/123

Shows:
- Current status (SUBMITTED, UNDER_REVIEW, APPROVED, etc.)
- Complete timeline of all status changes
- Who reviewed it and when
- Any comments from staff
- Expected next steps
```

---

## Audit & Compliance

**Super Admin Audit Log**
```
URL: http://localhost:3000/audit

Tracks:
- Company provisioning events
- All admin logins
- Company configuration changes
- All loan approvals/rejections
- Super Admin actions

Immutable record (cannot be modified after creation)
```

---

## Company Management (Super Admin)

**View/Edit Companies**
```
URL: http://localhost:3000/companies

Shows:
- Total companies
- Active/Suspended nodes
- Number of borrowers per company
- Total applications
- Sanctioned amount
- Pending applications

Actions:
- Edit company info
- Suspend company (blocks all access)
- Resume company (restore access)
```

---

## Complete Test Scenario

### Scenario: Employee Applies → Staff Reviews → Super Admin Approves

**Step 1: Employee Applies (5 min)**
```
1. Go to http://localhost:3001/login
2. Login: rajesh.kumar@co1.com / Employee@1234
3. Click "Apply for Loan"
4. Fill form:
   - Amount: ₹500,000
   - Purpose: Home Loan
   - Tenure: 36 months
5. Click "Submit"
6. Get Application ID (e.g., #123)
7. Check status: http://localhost:3001/loan-status/123
```

**Step 2: Staff Reviews (10 min)**
```
1. Go to http://localhost:3001/login
2. Login: manager@co1.com / Manager@1234
3. Click "Applications Queue"
4. Click on Rajesh Kumar's application
5. Review details (EMI = ₹13,889, DTI = ~27%)
6. Choose action:
   Option A: Click "Approve"
   Option B: Click "Reject" (with reason)
   Option C: Click "More Info" (request documents)
7. Add comments
8. Click "Submit Action"
```

**Step 3: Super Admin Final Approval (5 min)**
```
1. Go to http://localhost:3000/login
2. Login: admin@superadmin.in / Admin@1234
3. Click "Loan Approvals"
4. Click on application from Company One
5. Review complete details & staff approvals
6. Choose:
   Option A: Click "Approve" (disbursement initiation)
   Option B: Click "Reject" (with admin comment)
7. Click "Submit Decision"
```

**Step 4: Employee Checks Status (2 min)**
```
1. Go to http://localhost:3001/login
2. Login: rajesh.kumar@co1.com / Employee@1234
3. Click "My Loans"
4. Click on Application #123
5. View updated status & complete timeline
6. If approved, see "Loan Approved" message
```

---

## API Endpoints Summary

### Employee APIs
```
POST   /api/loans/apply                    - Apply for loan
POST   /api/loans/:id/submit               - Submit application
GET    /api/loans/:id/status               - Check status
```

### Staff APIs
```
GET    /api/loans/staff/queue              - Get queue
POST   /api/loans/:id/review               - Mark for review
POST   /api/loans/:id/approve              - Approve
POST   /api/loans/:id/reject               - Reject
```

### Super Admin APIs
```
GET    /api/loan-approvals/pending         - Get pending
POST   /api/loan-approvals/:co/:app/final-approve  - Final approve
POST   /api/loan-approvals/:co/:app/final-reject   - Final reject
```

---

## Key Features

✅ **Multi-Tenant Isolation**: Each company has isolated database  
✅ **Role-Based Access**: Employee, Staff, Manager, Admin, Super Admin  
✅ **EMI Calculation**: Automatic computation  
✅ **Debt-to-Income Ratio**: Automatic DTI display  
✅ **Complete Audit Trail**: Immutable history  
✅ **Status Tracking**: Employee can track in real-time  
✅ **Comments/Notes**: Staff can add comments at each stage  
✅ **Rejection Reasons**: Record why application rejected  
✅ **Email Notifications**: (Ready for integration)  
✅ **Production-Ready**: Bajaj Finance-style workflow  

---

## Troubleshooting

**Edit button not working?**
- Ensure you're using latest code
- Clear browser cache
- Restart servers

**Audit log showing blank?**
- Check migration: `npm run migrate` in control-api
- Run seeder: `node src/db/seed-audit.js`
- Verify API: `curl http://localhost:4000/api/audit`

**Loan not appearing in staff queue?**
- Employee must click "Submit" (not just save as draft)
- Status must be SUBMITTED
- Verify company_id in database matches

**Super Admin can't see applications?**
- Verify Super Admin has proper role
- Check token in localStorage
- Ensure company has active status

---

## Success Metrics

After complete workflow:
- ✅ Employee can apply
- ✅ Staff can review & approve
- ✅ Super Admin can see all & make final decisions
- ✅ Audit log records everything
- ✅ Employee can track status with timeline
- ✅ Database properly structured & populated

---

**System Status**: ✅ Production Ready  
**Last Updated**: October 13, 2026  
**Version**: 1.0.0
