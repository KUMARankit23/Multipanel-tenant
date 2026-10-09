# NEXUS LENDING SUITE - Implementation Tasks

## Phase 1: Backend Core (Week 1)

### Task 1: Setup Database Schemas & Migrations
**Priority:** CRITICAL  
**Effort:** 8 hours  
**Owner:** Backend  
**Depends on:** None

Create PostgreSQL schemas for control_db and all 4 company databases.

**Subtasks:**
1. Create control_db schema (tenants, super_admins, global_audit_logs)
2. Create co{1-4}_db schemas (users, applications, documents, repayments, audit_logs)
3. Create migration files (using db-migrate or Prisma)
4. Add indexes on company_id, created_at, status
5. Create seed scripts with demo data
6. Test isolation: co1_user cannot access co2_db

**Acceptance Criteria:**
- All 5 databases online
- All tables created with correct schema
- Database users created with correct privileges
- Seed data loaded
- Queries execute in < 100ms

---

### Task 2: Build Control API Core
**Priority:** CRITICAL  
**Effort:** 12 hours  
**Owner:** Backend  
**Depends on:** Task 1

Implement Control API (Super Admin backend) with company provisioning.

**Subtasks:**
1. Setup Express server on port 4000
2. Implement POST /api/auth/login (super admin)
3. Implement GET /api/companies (list all)
4. Implement POST /api/companies (provision new company)
5. Implement PATCH /api/companies/:id (edit)
6. Implement POST /api/companies/:id/suspend (tenant isolation)
7. Implement GET /api/audit (global audit logs)
8. Implement GET /health
9. Add JWT middleware (role validation)
10. Add error handling & logging

**Acceptance Criteria:**
- Control API starts on port 4000
- JWT login works (admin@platform.com / Admin@123456)
- Company CRUD endpoints work
- Audit logs recorded for all actions
- All endpoints return proper responses

---

### Task 3: Build Company API Core (×4)
**Priority:** CRITICAL  
**Effort:** 12 hours  
**Owner:** Backend  
**Depends on:** Task 1

Implement Company APIs (one per company) with tenant isolation.

**Subtasks:**
1. Setup Express servers on ports 5001-5004
2. Add tenant middleware (validates company_id from .env)
3. Implement POST /api/auth/register (customer self-registration)
4. Implement POST /api/auth/login (customer/staff)
5. Implement GET /api/auth/me
6. Implement GET /api/users (staff only, scoped to company)
7. Implement POST /api/users (company_admin only)
8. Implement GET /api/applications (scoped to company)
9. Implement POST /api/applications (create)
10. Implement GET /api/health
11. Add JWT middleware with company_id validation
12. Add error handling & logging

**Acceptance Criteria:**
- All 4 APIs start on correct ports
- Tenant middleware validates company_id
- JWT tokens include company_id claim
- All endpoints properly scoped
- Cross-company requests rejected (401)

---

### Task 4: Implement Loan Application Workflow APIs
**Priority:** HIGH  
**Effort:** 10 hours  
**Owner:** Backend  
**Depends on:** Task 3

Add loan application CRUD and workflow endpoints.

**Subtasks:**
1. Implement PUT /api/applications/:id (edit draft)
2. Implement POST /api/applications/:id/submit (submit for HR review)
3. Implement POST /api/applications/:id/decision (approve/reject)
4. Implement GET /api/applications/:id (single detail)
5. Implement status transitions (draft → submitted → pending_hr → under_review → approved/rejected)
6. Implement document upload endpoints
7. Implement document verification endpoints
8. Add audit logging for all state changes
9. Add Super Admin override capability
10. Add repayment schedule generation

**Acceptance Criteria:**
- Workflow transitions work correctly
- Status transitions validated
- Audit logs show all changes
- Super Admin can override any step
- Documents upload and verify correctly

---

### Task 5: Implement Authentication & Authorization
**Priority:** CRITICAL  
**Effort:** 8 hours  
**Owner:** Backend  
**Depends on:** Task 3

Add comprehensive auth with 6 roles and JWT.

**Subtasks:**
1. Implement bcrypt password hashing
2. Implement JWT generation & validation
3. Implement 6 roles: super_admin, company_admin, manager, officer, viewer, customer
4. Implement role-based middleware
5. Implement rate limiting per company (100 req/min)
6. Implement password reset flow
7. Implement account status (active/suspended/inactive)
8. Add 2FA preparation (TOTP secret generation)

**Acceptance Criteria:**
- Passwords hashed with bcrypt cost=12
- JWT tokens include role and company_id
- Role-based access enforced
- Rate limiting prevents abuse
- Password reset works

---

## Phase 2: Frontend Core (Week 2)

### Task 6: Build Control Web Dashboard
**Priority:** HIGH  
**Effort:** 16 hours  
**Owner:** Frontend  
**Depends on:** Task 2

Build Super Admin portal with company management.

**Subtasks:**
1. Setup React + Vite + Tailwind + Radix UI
2. Create main layout (header, sidebar, footer)
3. Build Dashboard page (metrics, company matrix)
4. Build Companies page (CRUD, suspend/resume)
5. Build Global Settings page
6. Build Audit Logs page (real-time stream)
7. Create multi-tenant company switcher
8. Create Super Admin banner (amber/cyan override indicator)
9. Implement command palette (Cmd+K)
10. Add role-based UI (hide unauthorized actions)

**Acceptance Criteria:**
- Control Web loads at http://localhost:3000
- Login works (admin@platform.com / Admin@123456)
- Company matrix displays all 4 companies
- CRUD actions work
- Real-time audit log shows events
- Super Admin banner visible

---

### Task 7: Build Company Web HR Portal
**Priority:** HIGH  
**Effort:** 14 hours  
**Owner:** Frontend  
**Depends on:** Task 3

Build HR/Supervisor portal for managing employee loans.

**Subtasks:**
1. Create main layout (header, sidebar)
2. Build Employer Facility Overview page
3. Build Employee Loan Ledger (searchable, sortable table)
4. Implement inline approve/reject actions
5. Build Document Request modal
6. Build Payroll Sync Widget
7. Build Policy Override Drawer (Super Admin only)
8. Add role-based access (HR/Manager only)
9. Implement real-time status updates
10. Add notifications

**Acceptance Criteria:**
- HR Portal loads at http://localhost:3001
- Employer facility metrics display
- Employee ledger shows demo data
- Approve/reject actions work
- Policy override visible to Super Admin

---

### Task 8: Build Employee Loan Application UI
**Priority:** HIGH  
**Effort:** 16 hours  
**Owner:** Frontend  
**Depends on:** Task 3

Build employee application flow with 4-step wizard.

**Subtasks:**
1. Create Application Dashboard (status, timeline)
2. Build 4-Step Wizard:
   - Step 1: Company Affiliation (SSO confirmation)
   - Step 2: HR & Employment Authorization
   - Step 3: Underwriting & Verification
   - Step 4: Instant Disbursement
3. Build Loan Term Recalculator (principal slider, term chips)
4. Build Document Vault (gov ID, paystubs, HR letter)
5. Build Amortization Schedule (bi-weekly)
6. Build Status Tracker (timeline view)
7. Add real-time status notifications
8. Add document verification badges

**Acceptance Criteria:**
- 4-step wizard navigable
- Loan term calculator responsive (live updates)
- Documents upload correctly
- Amortization schedule displays
- Status updates real-time

---

### Task 9: Build Underwriting Workbench
**Priority:** MEDIUM  
**Effort:** 12 hours  
**Owner:** Frontend  
**Depends on:** Task 3

Build underwriter decision workbench.

**Subtasks:**
1. Create Loan Pipeline page (Kanban or table view)
2. Build Application Detail side panel
3. Add borrower profile display (DTI, DSCR, liquidity)
4. Build underwriter memo input
5. Add decision buttons (approve/reject/more info)
6. Add multi-tier sign-off workflow
7. Add Super Admin override capability
8. Add application search & filtering

**Acceptance Criteria:**
- Pipeline shows all applications
- Application detail loads with full info
- Underwriter can make decisions
- Sign-off workflow enforced
- Super Admin override works

---

## Phase 3: Advanced Features (Week 3)

### Task 10: Implement Document Management
**Priority:** MEDIUM  
**Effort:** 8 hours  
**Owner:** Backend  
**Depends on:** Task 4

Add document upload, storage, and verification.

**Subtasks:**
1. Setup Multer for file uploads
2. Create per-company upload directories
3. Implement document type validation
4. Implement virus scanning (optional)
5. Implement document verification workflow
6. Add manual verification by HR/Manager
7. Add Super Admin override (admin-verified flag)
8. Test isolation: co1 files not accessible from co2

**Acceptance Criteria:**
- Files upload to per-company directory
- Document types validated
- Verification workflow works
- Files cannot cross company boundary
- Files served only to authorized users

---

### Task 11: Implement Reports & Analytics
**Priority:** MEDIUM  
**Effort:** 10 hours  
**Owner:** Backend  
**Depends on:** Task 4

Add reporting endpoints for dashboards.

**Subtasks:**
1. Implement GET /api/reports/summary (company stats)
2. Implement GET /api/reports/applications (application status breakdown)
3. Implement GET /api/reports/employees (employee participation rates)
4. Implement GET /api/reports/disbursements (payment reports)
5. Add date range filtering
6. Add export to CSV/Excel
7. Add chart data formatting
8. Add company isolation in reports

**Acceptance Criteria:**
- Report endpoints return correct data
- Date filtering works
- Export works
- Reports scoped to company

---

### Task 12: Implement Real-Time Notifications
**Priority:** MEDIUM  
**Effort:** 8 hours  
**Owner:** Backend  
**Depends on:** Task 4

Add notifications for application status changes.

**Subtasks:**
1. Setup WebSocket or polling mechanism
2. Implement notification events (status changes, document uploaded, etc.)
3. Add in-app notification badges
4. Add email notification option
5. Add SMS notification option (Twilio)
6. Implement notification history
7. Add notification preferences
8. Test isolation: notifications scoped to company

**Acceptance Criteria:**
- Notifications trigger on events
- Delivery works (in-app)
- Email delivery works
- Status updates in real-time

---

### Task 13: Implement Payroll Integration APIs
**Priority:** LOW  
**Effort:** 10 hours  
**Owner:** Backend  
**Depends on:** Task 4

Add APIs for payroll system integration (ADP, Workday, Gusto).

**Subtasks:**
1. Design payroll integration webhook
2. Implement POST /api/payroll/sync (receives deduction amounts)
3. Implement GET /api/payroll/status (sync status)
4. Add deduction calculation and validation
5. Add idempotency keys (prevent duplicate deductions)
6. Add error handling & retry logic
7. Add audit logging for payroll events
8. Test isolation: payroll scoped to company

**Acceptance Criteria:**
- Payroll sync API works
- Deductions calculated correctly
- Status tracked
- Errors handled gracefully

---

## Phase 4: Production Readiness (Week 4)

### Task 14: Build Monitoring & Observability
**Priority:** CRITICAL  
**Effort:** 8 hours  
**Owner:** DevOps  
**Depends on:** All backend tasks

Implement monitoring, alerting, and observability.

**Subtasks:**
1. Add Prometheus metrics to all APIs
2. Setup Prometheus scraping
3. Create Grafana dashboards per company
4. Add Slack alerts (company down, latency spike, error rate spike)
5. Implement health check endpoints (/health)
6. Add request logging (timestamps, status, latency)
7. Add error logging (stack traces, user context)
8. Add database query logging

**Acceptance Criteria:**
- Prometheus collects metrics from all APIs
- Grafana dashboards show company health
- Slack alerts fire correctly
- Health checks respond
- Logs contain all necessary info

---

### Task 15: Implement Automated Backups
**Priority:** CRITICAL  
**Effort:** 6 hours  
**Owner:** DevOps  
**Depends on:** Task 1

Setup automated backups with recovery testing.

**Subtasks:**
1. Create backup script (pg_dump all 5 databases)
2. Encrypt backups (AES-256)
3. Upload to S3
4. Schedule 4-hourly cron job
5. Keep 30-day rolling window
6. Implement restore procedure
7. Test restore (co1 restore doesn't affect co2)
8. Document RTO/RPO targets (< 1h RTO, < 4h RPO)

**Acceptance Criteria:**
- Backups run automatically
- Backups are encrypted
- S3 storage verified
- Restore test passes
- No cross-company contamination

---

### Task 16: Implement Security Hardening
**Priority:** CRITICAL  
**Effort:** 10 hours  
**Owner:** Backend + DevOps  
**Depends on:** All backend tasks

Add comprehensive security hardening.

**Subtasks:**
1. Add CORS headers
2. Add CSP headers
3. Add rate limiting (100 req/min per company)
4. Add input validation & sanitization
5. Add SQL injection prevention (parameterized queries)
6. Add XSS prevention
7. Add CSRF protection
8. Run security scan (OWASP ZAP)
9. Check for secrets in git
10. Verify no hardcoded credentials

**Acceptance Criteria:**
- CORS headers correct
- Rate limiting enforced
- Security headers present
- No SQL injection vulnerabilities
- No XSS vulnerabilities
- No secrets in git

---

### Task 17: Run 17 Isolation Tests (CT-01 to CT-17)
**Priority:** CRITICAL  
**Effort:** 6 hours  
**Owner:** QA  
**Depends on:** All backend tasks

Verify complete data isolation between companies.

**Subtasks:**
1. CT-01: Company 1 token works at Company 1 API
2. CT-02: Company 1 token REJECTED at Company 2 API
3. CT-03: Company 1 cannot guess Company 2 app IDs
4. CT-04: Database isolation enforced
5. CT-05: Company 1 staff only sees Company 1
6. CT-06: Company 2 staff cannot approve Company 1
7. CT-07: Path traversal blocked
8. CT-08: Company 1 cannot enumerate Company 2 employees
9. CT-09: Batch operations respect company boundary
10. CT-10: Admin endpoints protected
11. CT-11: File uploads isolated
12. CT-12: Company suspension doesn't affect others
13. CT-13: Audit logs segregated
14. CT-14: Rate limiting per company
15. CT-15: Cache doesn't leak
16. CT-16: JWT tampering detected
17. CT-17: Session isolation verified

**Acceptance Criteria:**
- All 17 tests PASS
- No cross-company data visible
- Isolation verified at all layers
- Results documented

---

### Task 18: Deploy to Production
**Priority:** CRITICAL  
**Effort:** 12 hours  
**Owner:** DevOps  
**Depends on:** Tasks 14-17

Execute full production deployment.

**Subtasks:**
1. Verify VPS infrastructure (SSH, PostgreSQL, ports)
2. Register 5 domains
3. Create 5 cPanel accounts
4. Create 5 PostgreSQL databases & users
5. Deploy SSL certificates (Let's Encrypt)
6. Configure Nginx reverse proxy
7. Deploy Control API (port 4000)
8. Deploy Company 1 API (port 5001)
9. Deploy Companies 2-4 APIs (ports 5002-5004)
10. Deploy Control Web
11. Deploy Company Webs (×4)
12. Verify all health endpoints (200 OK)
13. Run final isolation tests in production
14. Setup monitoring & alerts

**Acceptance Criteria:**
- All 5 domains respond with HTTPS
- All 5 APIs running (health 200 OK)
- All 5 frontends deployed
- Isolation tests pass in production
- Monitoring active
- Backups running

---

### Task 19: Customer UAT & Sign-Off
**Priority:** CRITICAL  
**Effort:** 8 hours  
**Owner:** QA  
**Depends on:** Task 18

Coordinate customer testing and get approval.

**Subtasks:**
1. Prepare UAT test plan
2. Create test user accounts (all 4 companies)
3. Conduct Super Admin testing
4. Conduct Company 1 staff testing
5. Conduct Company 2 staff testing
6. Conduct Company 3 staff testing
7. Conduct Company 4 staff testing
8. Conduct employee application workflow testing
9. Verify no cross-company data visible
10. Get written customer sign-off

**Acceptance Criteria:**
- All UAT tests pass
- No bugs blocking go-live
- Customer approves in writing
- "APPROVED FOR PRODUCTION" status

---

### Task 20: Go-Live & Post-Launch Support
**Priority:** CRITICAL  
**Effort:** 4 hours  
**Owner:** DevOps + Backend + Frontend + QA  
**Depends on:** Task 19

Execute go-live and support first week.

**Subtasks:**
1. Final infrastructure health check
2. Deploy to production (all services)
3. Verify all systems online (2 hours)
4. Enable 24/7 monitoring
5. On-call support first week
6. Incident response procedures
7. Customer communication
8. Post-launch retrospective

**Acceptance Criteria:**
- Platform live at all 5 domains
- 0 downtime
- All 4 companies operational
- 0 cross-company data leaks
- Monitoring shows green
- First week support provided

---

## Task Dependencies

```
Task 1 (Databases) 
   ↓
Task 2 (Control API)      Task 3 (Company APIs)
   ↓                              ↓
Task 6 (Control Web)      Task 4-5 (Auth, Workflows)
                                 ↓
                          Task 7-9 (Web UIs)
                                 ↓
                          Task 10-13 (Advanced Features)
                                 ↓
                     Task 14-16 (Monitoring, Backups, Security)
                                 ↓
                          Task 17 (Isolation Tests)
                                 ↓
                          Task 18 (Production Deploy)
                                 ↓
                          Task 19 (UAT & Sign-Off)
                                 ↓
                          Task 20 (Go-Live)
```

## Success Metrics

- ✅ All 20 tasks completed
- ✅ All 17 isolation tests passing
- ✅ 99.5% uptime first month
- ✅ API response < 200ms (p95)
- ✅ 0 cross-company data leaks
- ✅ 0 security vulnerabilities
- ✅ Customer UAT approved
- ✅ 4 companies live

