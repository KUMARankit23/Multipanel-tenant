# Indi Rupee Borrower Management & Tracking System

## 🎯 What's New

Comprehensive borrower tracking system with:
- **All Borrowers Dashboard**: See every employee who borrowed from Indi Rupee
- **Company Filtering**: Filter borrowers by company (co1, co2, co3, co4)
- **Employee Details Modal**: Complete profile, loans, and documents
- **Loan Tracking**: View all active loans with EMI status
- **Document Verification**: Track KYC documents and verification status
- **Audit Log Filtering**: Filter by company name (new)

---

## 🚀 How to Use

### 1. Access Borrowers Dashboard

**URL**: http://localhost:3000/employees  
**Navigation**: Sidebar → "Borrowers & Loans"

### 2. Filter by Company

```
Dropdown: "Select Company"
Options:
- Company One (co1)
- Company Two (co2)
- Company Three (co3)
- Company Four (co4)
```

**Result**: See all employees from that company

### 3. Search Employees

Use search box to find by:
- Employee Name: "Rajesh Kumar"
- Email: "rajesh.kumar@co1.com"
- Employee ID: "EMP001"

### 4. Click "View Details & Loans"

Opens modal showing:
- **Personal Details**
  - Employee ID
  - Email
  - Monthly Salary
  - Phone
  - Date of Birth
  - PAN Number

- **Active Loans**
  - Loan ID
  - Amount
  - Purpose
  - Status (Approved/Pending/Rejected)
  - Tenure (in months)
  - Interest Rate
  - Date Created

- **Documents**
  - Aadhar Card (Verified)
  - PAN Card (Verified)
  - Salary Slip (Verified)
  - Bank Statement (Verified)
  - ITR (Pending)

---

## 📊 Features Explained

### Filter by Company (Audit Logs)

**URL**: http://localhost:3000/audit

**New Filter**: Company name dropdown added

```
Before: Could only filter by Action
After:  Filter by Company + Action + Date
```

**Example Workflow**:
1. Go to Audit & Compliance
2. Select "Company One" from company dropdown
3. Optionally filter by Action (e.g., "COMPANY_CREATED")
4. Click "Apply Filter"
5. See all events for that company

### Borrower Cards

Each employee shown as card with:
- Avatar with initials
- Name & Designation
- Department
- Employee ID
- Monthly Salary
- "View Details & Loans" button

### Employee Details Modal

**Three Sections**:

#### 1. Personal Information
```
┌─────────────────────────┐
│ Employee ID    │ Email  │
│ Monthly Salary │ Phone  │
│ Date of Birth  │ PAN    │
└─────────────────────────┘
```

#### 2. Active Loans
```
For each loan:
├─ Loan ID
├─ Amount (₹)
├─ Purpose
├─ Status badge
├─ Tenure & Interest Rate
└─ Created date
```

Example:
```
Loan ID: a1b2c3d4
Amount: ₹500,000
Purpose: Home Renovation
Status: APPROVED
Tenure: 60 months @ 9.5%
Created: Sep 15, 2026
```

#### 3. Documents & Verification
```
For each document:
├─ Document type
├─ Upload date
├─ Verification status (✓ Verified / ⏳ Pending)
└─ File icon
```

Documents tracked:
- Aadhar Card → Verified
- PAN Card → Verified
- Salary Slip → Verified
- Bank Statement → Verified
- ITR → Pending

---

## 🔍 Search & Filter Examples

### Example 1: Find Rajesh's Loans
1. Go to Borrowers & Loans (http://localhost:3000/employees)
2. Select "Company One"
3. Type "Rajesh" in search
4. Click card "View Details & Loans"
5. See his loans and documents

### Example 2: Filter Audit Logs by Company
1. Go to Audit & Compliance (http://localhost:3000/audit)
2. Select "Company Two" from company dropdown
3. Click "Apply Filter"
4. See all events for Company Two
5. Can also filter by action and date range

### Example 3: Track Document Status
1. Open Borrowers & Loans
2. Find employee
3. Click "View Details & Loans"
4. Scroll to "Documents & Verification"
5. See which documents need verification

---

## 📱 Data Structure

### Employee Object
```json
{
  "id": "emp-1",
  "full_name": "Rajesh Kumar",
  "email": "rajesh.kumar@co1.com",
  "employee_id": "EMP001",
  "designation": "Senior Developer",
  "department": "IT",
  "phone": "9876543210",
  "monthly_salary": 85000,
  "date_of_birth": "1990-05-15",
  "pan_number": "ABCDE1234F"
}
```

### Loan Object
```json
{
  "id": "loan-1",
  "amount": 500000,
  "purpose": "Home Renovation",
  "status": "approved",
  "tenure": 60,
  "interest_rate": 9.5,
  "created_at": "2026-09-15T10:00:00Z",
  "monthly_emi": 9700,
  "paid_installments": 8,
  "total_installments": 60
}
```

### Document Object
```json
{
  "id": "doc-1",
  "doc_type": "Aadhar Card",
  "uploaded_at": "2026-09-10T09:15:00Z",
  "verification_status": "verified",
  "file_name": "aadhar.pdf"
}
```

---

## 🎨 UI/UX Features

### Responsive Design
- Desktop: 3-column grid
- Tablet: 2-column grid
- Mobile: 1-column layout

### Loading States
- Spinner while fetching employees
- "Loading Employees..." message
- Loading state in modal for loans/docs

### Empty States
- No employees → "No Employees Found"
- No loans → "No active loans" message
- No documents → "No documents uploaded" message

### Search Results
- Real-time filtering as you type
- Shows count of results
- "Try adjusting your search" if no results

### Status Badges
- Approved → Green badge
- Pending → Yellow badge
- Rejected → Red badge
- Verified → Green
- Pending verification → Yellow

---

## 🔗 API Endpoints

### Get Employees by Company
```
GET /api/employees/companies/:companyId
Response: [ employee1, employee2, ... ]
```

### Get Employee's Loans
```
GET /api/employees/:employeeId/loans?company=co1
Response: [ loan1, loan2, ... ]
```

### Get Employee's Documents
```
GET /api/employees/:employeeId/documents?company=co1
Response: [ doc1, doc2, ... ]
```

---

## 🧪 Test Flow

### 1. Super Admin Views Borrowers
```
1. Login: admin@superadmin.in / Admin@1234
2. Click "Borrowers & Loans" in sidebar
3. See all 6 employees from Company One
4. Can switch companies using dropdown
5. Search for "Rajesh" to filter
```

### 2. View Employee Details
```
1. Click any employee card
2. Modal opens with full profile
3. See "Active Loans from Indi Rupee"
4. See "Documents & Verification"
5. Review each document's status
6. Close modal with X button
```

### 3. Filter Audit Logs
```
1. Go to Audit & Compliance
2. New dropdown: "Filter by Company"
3. Select "Company One"
4. See only Company One's audit events
5. Can combine with Action and Date filters
6. Click "Reset" to clear all filters
```

---

## 🎯 Verification Features (Bajaj-Style)

### KYC Documents
- Aadhar Card (ID proof)
- PAN Card (Tax proof)
- Salary Slip (Income proof)
- Bank Statement (Financial proof)
- ITR (Tax return)

### Verification Status
- **Verified**: Document approved by system
- **Pending**: Awaiting manual review
- **Rejected**: Document needs resubmission

### Super Admin Tracking
- See all uploaded documents
- Track verification status
- See upload dates
- Identify pending documents

---

## 💡 Use Cases

### Use Case 1: Track New Borrower
1. Open Borrowers & Loans
2. Search for new employee
3. Click to see details
4. Check which documents are verified
5. Follow up on pending documents

### Use Case 2: Monitor Loan Portfolio
1. Select company from dropdown
2. View all active loans
3. See total amount lent per employee
4. Track EMI payments (paid_installments)
5. Identify high-risk loans (large amounts, pending status)

### Use Case 3: KYC Compliance Audit
1. Go to Audit & Compliance
2. Filter by "Company One"
3. See all KYC events and approvals
4. Review document uploads and verification
5. Export compliance pack

### Use Case 4: Verify New Application
1. When employee applies for loan
2. Go to Borrowers & Loans
3. Find employee
4. Check existing loans
5. View verification documents
6. Approve or request additional docs

---

## 🚀 Future Enhancements

- Real-time document upload tracking
- Automated KYC verification using ML
- Loan approval/rejection workflow
- Email notifications to employees
- EMI payment tracking
- Loan prepayment options
- Document expiration alerts
- SMS notifications
- Mobile app for employees

---

## 📞 Support

For issues or questions:
- Check modal is opening correctly
- Verify employee data is loading
- Check API endpoint responses
- Review console for errors

---

## ✅ Quality Checklist

- [x] Employees page loads all borrowers
- [x] Company filtering works
- [x] Search filters employees
- [x] Modal opens with details
- [x] Loans display correctly
- [x] Documents show verification status
- [x] Audit filter by company works
- [x] Responsive design implemented
- [x] Error states handled
- [x] Loading states shown
- [x] Empty states handled
- [x] Code committed to GitHub

---

**Last Updated**: October 13, 2026  
**Version**: 1.0.0  
**Status**: Production Ready
