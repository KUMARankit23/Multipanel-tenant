# Indi Rupee Platform - Test Credentials

## Super Admin Portal (localhost:3000)

### Login Credentials
```
Email: admin@superadmin.in
Password: Admin@1234
```

**Access**: Company management, audit logs, tenant provisioning, platform controls

---

## Company Staff Portal (localhost:3001 - Staff View)

### Staff Credentials (co1 - co4)

#### co1 (Company One)
```
Admin:   admin@co1.com / Admin@1234
Manager: manager@co1.com / Manager@1234
Officer: officer@co1.com / Officer@1234
Viewer:  viewer@co1.com / Viewer@1234
```

#### co2 (Company Two)
```
Admin:   admin@co2.com / Admin@1234
Manager: manager@co2.com / Manager@1234
Officer: officer@co2.com / Officer@1234
Viewer:  viewer@co2.com / Viewer@1234
```

#### co3 (Company Three)
```
Admin:   admin@co3.com / Admin@1234
Manager: manager@co3.com / Manager@1234
Officer: officer@co3.com / Officer@1234
Viewer:  viewer@co3.com / Viewer@1234
```

#### co4 (Company Four)
```
Admin:   admin@co4.com / Admin@1234
Manager: manager@co4.com / Manager@1234
Officer: officer@co4.com / Officer@1234
Viewer:  viewer@co4.com / Viewer@1234
```

---

## Employee Portal (localhost:3001 - Employee View)

### Employee Credentials (co1)
```
Rajesh Kumar:  rajesh.kumar@co1.com / Employee@1234
Priya Sharma:  priya.sharma@co1.com / Employee@1234
Anil Singh:    anil.singh@co1.com / Employee@1234
Deepa Verma:   deepa.verma@co1.com / Employee@1234
Vikram Patel:  vikram.patel@co1.com / Employee@1234
Sneha Gupta:   sneha.gupta@co1.com / Employee@1234
```

### Employee Credentials (co2, co3, co4)
Same format: `firstname.lastname@coX.com` with password `Employee@1234`

---

## API Endpoints

### Control API (Super Admin)
- **Base URL**: http://localhost:4000
- **Companies**: GET/POST /api/companies, PATCH /api/companies/:id
- **Audit Logs**: GET /api/audit
- **Auth**: POST /api/auth/login

### Company API (Staff & Employee)
- **Base URL**: 
  - co1: http://localhost:5001
  - co2: http://localhost:5002
  - co3: http://localhost:5003
  - co4: http://localhost:5004
- **Applications**: GET/POST /api/applications
- **Employees**: GET /api/employees
- **Auth**: POST /api/auth/login
- **Reports**: GET /api/reports

---

## Quick Test Flow

### 1. Super Admin Testing
1. Go to http://localhost:3000
2. Login with `admin@superadmin.in` / `Admin@1234`
3. View Companies page - should show all 4 companies
4. Click Edit Company - modal should open
5. Update company details and save
6. Go to Audit & Compliance - should see audit trail
7. Test filters and export

### 2. Staff Testing
1. Go to http://localhost:3001
2. Login with `admin@co1.com` / `Admin@1234`
3. View loan applications in dashboard
4. Create new application
5. See applications status tracked

### 3. Employee Testing
1. Go to http://localhost:3001
2. Login with `rajesh.kumar@co1.com` / `Employee@1234`
3. View dashboard (should show only their data)
4. Apply for new loan
5. Track application status

---

## Reset/Reseed Data

To clear and reseed all data:

```bash
cd company-api

# For co1
npm run seed:co1

# For co2
npm run seed:co2

# For co3
npm run seed:co3

# For co4
npm run seed:co4

# For all companies
npm run seed:all
```

---

## Notes

- All passwords follow pattern: `[Role]@1234`
- All platforms deployed locally (no internet required)
- Data is persistent in PostgreSQL
- Multi-tenant isolation enforced at database level
- Role-based access control (RBAC) implemented:
  - **Super Admin**: Full platform control
  - **Company Admin**: Full control of their tenant
  - **Manager**: Loan approval authority
  - **Officer**: Loan processing, document review
  - **Viewer**: Read-only access
  - **Employee**: Apply for loans, view own status
