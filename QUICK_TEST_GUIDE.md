# Quick Test Guide - Indi Rupee Platform

## Starting the Application Stack

### Terminal 1: Start Control API (Super Admin Backend)
```bash
cd loan-platform/control-api
npm install  # Only first time
npm start
# Runs on http://localhost:4000
```

### Terminal 2: Start Company API (Employee Backend)
```bash
cd loan-platform/company-api
npm install  # Only first time
npm start
# Runs on http://localhost:5001
```

### Terminal 3: Start Control Web (Super Admin Portal)
```bash
cd loan-platform/control-web
npm install  # Only first time
npm run dev
# Runs on http://localhost:3000
```

### Terminal 4: Start Company Web (Employee Portal)
```bash
cd loan-platform/company-web
npm install  # Only first time
npm run dev
# Runs on http://localhost:3001
```

## Test Scenarios

### Super Admin Portal (http://localhost:3000)

**Test 1: Login as Super Admin**
- URL: `http://localhost:3000/login`
- Email: `admin@platform.com`
- Password: `Admin@123456`
- Expected: Dashboard loads with "Indi Rupee" branding
- ✅ Verify: Header says "Indi Rupee" (not "Bharat Bank")

**Test 2: View Dashboard**
- Navigate to Dashboard
- ✅ Verify: Shows platform overview metrics
- ✅ Verify: Company list visible
- ✅ Verify: Branding says "Indi Rupee" in sidebar

**Test 3: Add Company**
- Click "Add Company" button
- Fill in:
  - Company Name: "TechCorp Finance"
  - Domain: "techcorp.loan.in"
  - Industry: "Technology"
  - Contact: "John Tech"
  - Admin Email: "admin@techcorp.in"
- ✅ Verify: Company created and appears in list

**Test 4: View Companies**
- Click "Tenant Provisioning" (Companies page)
- ✅ Verify: Lists all companies
- ✅ Verify: Shows status badges (Active/Suspended)
- ✅ Verify: Shows action buttons (Edit, Suspend/Resume)

**Test 5: Audit Log**
- Click "Audit & Compliance"
- ✅ Verify: Shows immutable audit trail
- ✅ Verify: Can filter by action
- ✅ Verify: Shows all operations logged

**Test 6: Logout**
- Click logout button (user avatar dropdown)
- ✅ Verify: Redirects to login
- ✅ Verify: Token cleared from localStorage

---

### Employee Portal (http://localhost:3001)

**Test 7: Employee Login**
- URL: `http://localhost:3001/login`
- Select Tab: "👤 Employee"
- Email: `rajesh.kumar@co1.com`
- Password: `Employee@1234`
- Expected: Dashboard loads with employee profile
- ✅ Verify: Header says "Indi Rupee Loans"
- ✅ Verify: Shows profile card with employee info

**Test 8: View Dashboard as Employee**
- After login
- ✅ Verify: Shows employee profile card
- ✅ Verify: Shows "My Applications" section
- ✅ Verify: Quick action buttons visible
- ✅ Verify: No Staff-only pages in navigation

**Test 9: Create New Application**
- Click "New Application" or "New Loan Application"
- Fill form:
  - Loan Amount: 500000
  - Tenure: 12
  - Purpose: "Home Renovation"
  - Notes: "Need funds for renovation project"
- Click "Submit Application"
- ✅ Verify: Application created
- ✅ Verify: Redirects to application detail
- ✅ Verify: Shows "Draft" status

**Test 10: View My Applications**
- Click "Applications" in sidebar
- ✅ Verify: Lists all employee's applications
- ✅ Verify: Shows status tabs (All, Submitted, Under Review, etc.)
- ✅ Verify: Can click on application to view details

**Test 11: View Application Details**
- Click on any application
- ✅ Verify: Shows loan details (amount, purpose, tenure)
- ✅ Verify: Shows document upload section
- ✅ Verify: Shows status history timeline
- ✅ Verify: Can upload documents

**Test 12: Upload Document**
- On Application Detail page
- Click file input and select a PDF
- Click "Upload Document"
- ✅ Verify: Document appears in dossier
- ✅ Verify: Can download document

**Test 13: Staff Login (Manager)**
- Logout as employee
- Select Tab: "⚙️ Staff"
- Email: `manager@co1.com`
- Password: `Manager@1234`
- ✅ Verify: Dashboard shows "Loan Dashboard" heading
- ✅ Verify: Shows staff metrics (Total, Submitted, Approved, etc.)

**Test 14: Staff View - Employees Page**
- Click "Employee Roster" in sidebar
- ✅ Verify: Shows list of employees
- ✅ Verify: Can search employees
- ✅ Verify: Can see loan history per employee

**Test 15: Staff View - Applications Queue**
- Click "Underwriting Pipeline"
- ✅ Verify: Shows ALL applications (not just own)
- ✅ Verify: Shows borrower name and contact
- ✅ Verify: Status tabs work

**Test 16: Staff Review Application**
- Click on application in queue
- ✅ Verify: Shows full appraisal workspace
- ✅ Verify: Decision action dropdown visible
- ✅ Verify: Can select action (Review, More Info, Approve, Reject)
- ✅ Verify: Can enter committee notes
- ✅ Verify: Can submit decision

**Test 17: Navigation Role-Based Hiding**
- As employee, check sidebar
- ✅ Verify: Only sees: Dashboard, Applications
- ✅ Verify: Does NOT see: Employees, Users, Reports, Audit
- Logout and login as staff
- ✅ Verify: Sees: Dashboard, Applications, Employees, Users, Reports
- Logout and login as admin
- ✅ Verify: Sees: All pages including Audit

**Test 18: Logout as Staff**
- Click logout button
- ✅ Verify: Redirects to login
- ✅ Verify: Token cleared

---

## Branding Verification Checklist

### Control Web (Super Admin)
- [ ] Page title says "Indi Rupee" (not "Bharat Bank")
- [ ] Sidebar says "Indi Rupee Loan Platform"
- [ ] Login page says "Indi Rupee"
- [ ] All references to "Syndication OS" removed
- [ ] All references to "Bharat Bank" replaced with "Indi Rupee"

### Company Web (Employee)
- [ ] Page title says "Indi Rupee Loans"
- [ ] Sidebar says "Indi Rupee Loans"
- [ ] Subtitle says "Employee Portal" or "Employee Loan Platform"
- [ ] Login page emoji is 💰 (not 🏦)
- [ ] All branding consistent

---

## API Endpoint Testing

### Test Super Admin Endpoints
```bash
# Test Control API
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@platform.com","password":"Admin@123456"}'

# Expected Response:
# {
#   "token": "eyJ...",
#   "admin": {
#     "id": "...",
#     "email": "admin@platform.com",
#     "name": "Platform Admin"
#   }
# }
```

### Test Employee Endpoints
```bash
# Test Company API
curl -X POST http://localhost:5001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"rajesh.kumar@co1.com","password":"Employee@1234","user_type":"customer"}'

# Expected Response:
# {
#   "token": "eyJ...",
#   "user": {
#     "id": "...",
#     "email": "rajesh.kumar@co1.com",
#     "name": "Rajesh Kumar",
#     "role": "customer"
#   }
# }
```

---

## Common Issues & Solutions

### Issue: CORS errors
- **Solution**: Make sure all APIs are running on correct ports
- control-api should be on 4000
- company-api should be on 5001

### Issue: Login fails with "Invalid credentials"
- **Solution**: Check credentials in test data
- Verify backend database is initialized
- Check .env files have correct database URLs

### Issue: Applications page is blank
- **Solution**: 
  - Check API is returning data
  - Verify token is being sent in Authorization header
  - Check browser console for errors

### Issue: Branding still shows "Bharat Bank"
- **Solution**: 
  - Hard refresh browser (Ctrl+Shift+R)
  - Clear localStorage
  - Verify file changes were saved

### Issue: Navigation pages not appearing
- **Solution**:
  - Verify user role in localStorage
  - Check StaffRoute and AdminRoute in App.jsx
  - Verify token is valid (check 401 errors)

---

## Performance Tips

1. **Database Optimization**: Ensure indexes on company_id, user_id, status columns
2. **Caching**: Applications list can be cached for better performance
3. **Pagination**: Default 15 items per page to reduce payload
4. **Lazy Loading**: Implement for employee details and documents

---

## Security Checklist

- [ ] All API calls include Authorization header with token
- [ ] Token refresh implemented (if needed)
- [ ] 401 responses handled properly (logout on invalid token)
- [ ] HTTPS enabled on production
- [ ] CORS properly configured
- [ ] Input validation on all forms
- [ ] Password requirements enforced
- [ ] Audit logging enabled

