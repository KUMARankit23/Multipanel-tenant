# Complete Loan Application System - Final Test Guide

## System Ready ✅

Your complete Bajaj Finance-style loan application system is now ready with:
- ✅ Employee loan applications
- ✅ Corporate staff review queue
- ✅ Super Admin final approval dashboard
- ✅ Complete audit trails
- ✅ Production database schema
- ✅ Role-based access control

---

## START SERVERS

### Terminal 1: Control Web (Super Admin Portal)
```bash
cd loan-platform/control-web
npm run dev
# Runs on http://localhost:3000
```

### Terminal 2: Control API (Backend)
```bash
cd loan-platform/control-api
npm start
# Runs on http://localhost:4000
```

### Terminal 3: Company API (Per-company backend)
```bash
cd loan-platform/company-api
npm start
# Runs on http://localhost:5001
```

### Terminal 4: Company Web (Employee & Staff Portal)
```bash
cd loan-platform/company-web
npm run dev
# Runs on http://localhost:3001
```

---

## TEST CREDENTIALS

### Super Admin (Final Approval Authority)
- **Portal**: http://localhost:3000
- **Email**: admin@superadmin.in
- **Password**: Admin@1234
- **Access**: Approve/reject all loans, manage companies, view audit

### Company Admin (Company Authority)
- **Portal**: http://localhost:3001
- **Email**: admin@co1.com
- **Password**: Admin@1234
- **Access**: All staff powers + company configuration

### Manager (Approval Authority)
- **Portal**: http://localhost:3001
- **Email**: manager@co1.com
- **Password**: Manager@1234
- **Access**: Review, approve, reject applications

### Officer (Review Authority)
- **Portal**: http://localhost:3001
- **Email**: officer@co1.com
- **Password**: Officer@1234
- **Access**: Review, mark for review, request info (cannot approve)

### Employees (Applicants)
All use password: **Employee@1234**
- rajesh.kumar@co1.com
- priya.sharma@co1.com
- anil.singh@co1.com
- deepa.verma@co1.com
- vikram.patel@co1.com
- sneha.gupta@co1.com

---

## COMPLETE END-TO-END TEST (20 minutes)

### Phase 1: Employee Applies (5 min)

**Step 1.1: Employee Login**
```
1. Go to http://localhost:3001/login
2. Enter: rajesh.kumar@co1.com
3. Enter: Employee@1234
4. Click LOGIN
```

**Step 1.2: Apply for Loan**
```
1. Click "Apply for Loan" button
2. Fill Loan Details:
   - Loan Amount: 500000
   - Purpose: Home Loan
   - Tenure: 36 months
3. Review EMI Calculation (should show ~₹13,889/month)
4. Click "Continue to Review"
5. Click "Confirm & Submit"
6. Save Application ID shown in success screen
```

**Step 1.3: Verify Application Submitted**
```
1. Click "My Loans"
2. Should see application with status "SUBMITTED"
3. Click on it to view status timeline
```

---

### Phase 2: Staff Reviews (10 min)

**Step 2.1: Staff Login**
```
1. Go to http://localhost:3001/login
2. Enter: manager@co1.com
3. Enter: Manager@1234
4. Click LOGIN
```

**Step 2.2: Access Applications Queue**
```
1. Click "Applications Queue" in navigation
2. See Rajesh Kumar's application in SUBMITTED filter
3. Should show:
   - Employee name & email
   - Loan amount: ₹500,000
   - EMI: ₹13,889
   - Monthly salary
   - DTI ratio
```

**Step 2.3: Review Application**
```
1. Click on Rajesh Kumar's application card
2. Modal opens with full details:
   - Applicant info
   - Loan details (amount, EMI, tenure)
   - Debt-to-income ratio (DTI)
   - Monthly salary
```

**Step 2.4: Take Action**
```
OPTION A - Approve:
1. Click "✓ Approve" button
2. Add approval comments
3. Click "Submit Action"
4. Application moves to Super Admin queue

OPTION B - Reject:
1. Click "✕ Reject" button
2. Add rejection reason
3. Click "Submit Action"
4. Application status becomes REJECTED

OPTION C - Request Info:
1. Click "❓ More Info" button
2. Add request for documents
3. Click "Submit Action"
4. Application stays UNDER_REVIEW
```

**For this test, choose APPROVE**

**Step 2.5: Verify Status Changed**
```
1. Filter by "APPROVED" status
2. Rajesh's application should now appear there
3. Click on it to see it's marked "APPROVED"
```

---

### Phase 3: Super Admin Final Approval (5 min)

**Step 3.1: Super Admin Login**
```
1. Go to http://localhost:3000/login
2. Enter: admin@superadmin.in
3. Enter: Admin@1234
4. Click LOGIN
```

**Step 3.2: View Loan Approvals Queue**
```
1. Click "Loan Approvals" in navigation
2. See badge showing pending applications count
3. See Rajesh Kumar's application:
   - From Company One
   - Amount: ₹500,000
   - Status: APPROVED (waiting for Super Admin)
```

**Step 3.3: Review Application Details**
```
1. Click on Rajesh's application card
2. Modal shows:
   - Complete applicant profile
   - Loan details & EMI
   - Company info
   - Staff approval comments
   - Debt-to-income ratio
   - Timeline of reviews
```

**Step 3.4: Make Final Decision**
```
OPTION A - Final Approve:
1. Click "Approve" button
2. Add final approval comments
3. Click "Submit Decision"
4. Application status becomes FINAL_APPROVED
5. Disbursement initiated

OPTION B - Final Reject:
1. Click "Reject" button
2. Add final rejection reason
3. Click "Submit Decision"
4. Application status becomes FINAL_REJECTED
```

**For this test, choose APPROVE**

---

### Phase 4: Employee Checks Final Status (2 min)

**Step 4.1: Employee Login**
```
1. Go to http://localhost:3001/login
2. Enter: rajesh.kumar@co1.com
3. Enter: Employee@1234
4. Click LOGIN
```

**Step 4.2: View My Loans**
```
1. Click "My Loans"
2. See application with status "APPROVED" (or "FINAL_APPROVED")
3. EMI amount locked: ₹13,889/month
```

**Step 4.3: View Complete Timeline**
```
1. Click on the application
2. See complete timeline:
   - Application created (DRAFT)
   - Employee submitted (SUBMITTED)
   - Staff reviewed (UNDER_REVIEW)
   - Staff approved (APPROVED)
   - Super Admin approved (FINAL_APPROVED)
3. All timestamps and who took each action shown
```

---

## SUPER ADMIN FEATURES TEST

### Company Management
```
URL: http://localhost:3000/companies

Test:
1. Click "Edit Company" on Company One
2. Verify modal opens with current details
3. Update contact person
4. Click "Save Changes"
5. Verify update successful
6. Try "Suspend Pod" button
7. Verify company status changes to suspended
8. Click "Resume Pod" to restore
```

### Audit Log
```
URL: http://localhost:3000/audit

Test:
1. Should see all system activities:
   - Company provisioning events
   - Admin logins
   - Company updates
   - Loan approvals
2. Filter by company name
3. Filter by action
4. Filter by date range
5. Click "Export Compliance Pack"
```

---

## DATABASE VERIFICATION

### Check Application Status Changes
```bash
# In control-api terminal
psql -U postgres -d control_db

SELECT id, status, submitted_at, approved_at 
FROM companies 
LIMIT 5;

SELECT id, customer_id, status, emi_amount 
FROM applications 
ORDER BY created_at DESC 
LIMIT 5;

SELECT * FROM application_status_history 
WHERE application_id = <app_id> 
ORDER BY changed_at ASC;
```

---

## EXPECTED RESULTS

### After Complete Workflow:

✅ **Application Status Progression**
```
DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → FINAL_APPROVED
```

✅ **Status History Recorded**
```
- Employee submits (who, when)
- Staff reviews (who, when)
- Staff approves (who, when, comments)
- Super Admin approves (who, when, comments)
```

✅ **EMI Calculated Correctly**
```
EMI = Loan Amount ÷ Months
500,000 ÷ 36 = 13,888.89 ≈ ₹13,889
```

✅ **Debt-to-Income Shown**
```
DTI% = (EMI ÷ Monthly Salary) × 100
(13,889 ÷ 50,000) × 100 = 27.78%
```

✅ **Audit Trail Complete**
```
- Company creation events logged
- All admin actions logged
- All loan decisions logged
- Immutable records
```

✅ **Employee Can Track Status**
```
- See current status
- See complete timeline
- Know who approved/rejected
- Know when each action taken
```

---

## TROUBLESHOOTING

### Problem: "Can't login"
**Solution**: Check you're in right portal (3000 for Super Admin, 3001 for Company)

### Problem: "Applications queue is empty"
**Solution**: Employee must SUBMIT application (not just save as draft)

### Problem: "Edit button not working"
**Solution**: Clear browser cache, restart servers

### Problem: "Audit log shows blank"
**Solution**: Run `npm run migrate` in control-api, then `node src/db/seed-audit.js`

### Problem: "Super Admin can't see applications"
**Solution**: Verify staff approved application first, then refresh page

### Problem: "EMI calculation wrong"
**Solution**: Check if tenure is in months (12-60)

---

## VERIFICATION CHECKLIST

- [ ] Employee can apply for loan
- [ ] Application shows SUBMITTED status
- [ ] Staff can see applications in queue
- [ ] Staff can click and view full details
- [ ] Staff can approve/reject with comments
- [ ] Application moves to Super Admin queue
- [ ] Super Admin can see pending applications
- [ ] Super Admin can view complete approval details
- [ ] Super Admin can make final decision
- [ ] Employee can track status with timeline
- [ ] Audit log shows all activities
- [ ] Super Admin can edit companies
- [ ] Applications have correct EMI calculation
- [ ] DTI ratio displays correctly
- [ ] Complete status history recorded in database

---

## SUCCESS!

When all checks pass, your system is production-ready with:
- ✅ Complete multi-tenant loan application workflow
- ✅ Proper role-based access control
- ✅ Automatic EMI calculations
- ✅ Complete audit trail
- ✅ Real-time status tracking
- ✅ Production database schema

---

**System Version**: 1.0.0  
**Last Updated**: October 13, 2026  
**Status**: Ready for Deployment
