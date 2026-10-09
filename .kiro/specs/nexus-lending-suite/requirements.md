# NEXUS LENDING SUITE - Requirements

## Overview
Build a production-grade multi-company enterprise lending platform with:
- 1 Super Admin control plane (omniscient, full override)
- 4 fully-isolated tenant company nodes
- Company HR/supervisor portals
- Corporate employee loan desks
- Real-time monitoring and dashboards

## Core Requirements

### R1: Super Admin Control Plane
**As a** Super Admin  
**I want to** have complete visibility and control over all companies  
**So that** I can manage the entire platform from one dashboard

#### Acceptance Criteria
1. Dashboard shows aggregated metrics (portfolio balance, active loans, employee count)
2. Company fleet matrix with live status, health, and port mapping
3. Real-time audit stream showing all platform events
4. Super Admin can impersonate any company with one click
5. Super Admin can override any company decision (loan terms, KYC flags, etc.)
6. Global settings for all companies accessible
7. Super Admin banner visible when in override mode (amber/cyan high-visibility)

### R2: Company HR & Supervisor Portal
**As a** Company HR/Supervisor  
**I want to** manage employee loan requests with full visibility  
**So that** I can approve/reject loans efficiently and safely

#### Acceptance Criteria
1. Employer facility overview (credit limit, utilization, enrolled staff)
2. Payroll bridge status (ADP/Workday/Gusto integration status)
3. Employee loan request ledger (searchable, sortable, filterable)
4. Inline approve/reject actions for each application
5. Document request capability
6. Loan term visibility (principal, APR, term, deduction amount)
7. Payroll auto-deduction settlement widget
8. Super Admin policy override drawer (adjustable borrowing limits, APR discounts)

### R3: Employee Loan Desk & Borrower Experience
**As an** Employee  
**I want to** apply for a salary-linked loan with preferential terms  
**So that** I can get funds quickly without hard credit checks

#### Acceptance Criteria
1. Single Sign-On (SSO) with work email
2. Display employer-subsidized terms (6.8% APR, $0 origination fees, no credit bureau hit)
3. Interactive loan term recalculator (principal slider, term chips)
4. 4-step visual journey tracker (affiliation → HR auth → underwriting → disbursement)
5. Document vault (gov ID, paystubs, HR letter) with verification badges
6. Repayment amortization schedule (bi-weekly)
7. Super Admin can impersonate borrower and override any step
8. Real-time status updates

### R4: Underwriting Decision Workbench
**As an** Underwriter  
**I want to** review loan applications with rich data and make decisions  
**So that** I can approve/reject applications quickly and consistently

#### Acceptance Criteria
1. Kanban or dense table view of applications by status
2. Side-by-side borrower profile (salary, tenure, DTI, DSCR)
3. Underwriter memo input with macro buttons
4. Multi-tier cryptographic sign-off (officer → risk engine → manager)
5. Liquidity cushion charts
6. Super Admin can override decision or recalculate terms

### R5: Database-Level Isolation
**As a** Company  
**I want** my data isolated at the database level  
**So that** no other company can access my data even if APIs fail

#### Acceptance Criteria
1. Each company has own PostgreSQL database (co1_db, co2_db, etc.)
2. Each company has own database user with minimal privileges
3. Database user cannot access other company databases
4. All queries scoped to company_id
5. Verified by 17 isolation tests (CT-01 to CT-17)

### R6: Token-Level Isolation
**As a** Company 1 Employee  
**I want** my JWT token to be rejected by Company 2's API  
**So that** I cannot access Company 2's data through token manipulation

#### Acceptance Criteria
1. Company 1's JWT includes company_id claim
2. Company 2's API validates token's company_id matches its own
3. Mismatched company_id = 401 Unauthorized
4. Token tampering detected and rejected

### R7: API-Level Isolation
**As a** Company 1 API  
**I want** to reject all requests from Company 2 tokens  
**So that** cross-company data access is impossible

#### Acceptance Criteria
1. Tenant middleware validates company_id from request
2. Middleware reads COMPANY_ID from server's .env (never from request)
3. Mismatch = 401 Unauthorized
4. All endpoints protected

### R8: Real-Time Monitoring & Alerting
**As an** Operations Team  
**I want** to see all APIs online and get alerted if any goes down  
**So that** I can respond to incidents in < 30 minutes

#### Acceptance Criteria
1. Prometheus scrapes all 5 APIs every 60 seconds
2. Grafana dashboards show company health
3. Slack alerts on company down
4. Slack alerts on latency spike (p95 > 3s)
5. Slack alerts on error rate spike (>5%)
6. Health check endpoints on all APIs (GET /health)

### R9: Automated Backups & Disaster Recovery
**As an** Operations Team  
**I want** automated backups every 4 hours with tested restore  
**So that** we can recover from any failure in < 4 hours

#### Acceptance Criteria
1. PostgreSQL dumps every 4 hours
2. Backups encrypted and stored off-site (S3)
3. Keep 30-day history
4. Restore test: restore Co1 without affecting Co2
5. RPO = 4 hours, RTO = 1 hour

### R10: Production Infrastructure
**As a** DevOps Team  
**I want** the platform deployed to production with SSL/HTTPS  
**So that** all customer data is encrypted in transit

#### Acceptance Criteria
1. 5 domains with Let's Encrypt SSL certificates
2. Nginx reverse proxy routing traffic
3. All traffic HTTPS only
4. SSL Labs A+ grade
5. 8GB+ RAM, 100GB+ disk available
6. All ports open (22, 80, 443, 3000-5004)

### R11: Security Hardening
**As a** Security Team  
**I want** the platform hardened against common attacks  
**So that** we meet enterprise security standards

#### Acceptance Criteria
1. All passwords hashed with bcrypt (cost 12)
2. JWT signed with strong secret (32+ chars)
3. Rate limiting per company (100 req/min per company)
4. CORS headers properly configured
5. SQL injection prevented (parameterized queries)
6. XSS prevention (Content-Security-Policy headers)
7. CSRF protection on state-changing endpoints
8. No secrets in git history

### R12: User Authentication & Authorization
**As a** Platform  
**I want** role-based access control enforced  
**So that** users can only access data they're authorized for

#### Acceptance Criteria
1. 6 roles: super_admin, company_admin, manager, officer, viewer, customer
2. Super Admin: full platform access
3. Company Admin: full company access
4. Manager: approve/reject applications
5. Officer: review applications
6. Viewer: read-only
7. Customer: apply, upload docs, track status
8. Role-based UI (hide unauthorized buttons)

## Non-Functional Requirements

### Performance
- API response time < 200ms (p95)
- Frontend load time < 2s
- Dashboard refresh < 1s
- Batch operations handle 1000+ items

### Scalability
- Support 100+ companies without code changes
- Support 10,000+ employees per company
- Support 100,000+ loan applications
- Database query performance remains < 200ms

### Availability
- Uptime target: 99.5% (monthly)
- Company isolation means 1 company failure doesn't affect others
- Graceful degradation if 1 company API goes down

### Security
- All traffic HTTPS/TLS 1.2+
- No data leaks between companies (verified by 17 tests)
- Database isolation at OS level
- Backups encrypted
- Audit logs segregated per company

## Architecture Decisions

### Database Design
- 1 control_db (Super Admin data)
- 4 co{N}_db databases (one per company)
- Never store cross-company data
- All queries scoped to company_id

### API Design
- RESTful endpoints
- JWT authentication
- Company_id from server .env (never from request)
- Tenant middleware on all routes

### Frontend Design
- React + Vite (fast builds)
- Tailwind CSS (enterprise aesthetic)
- Lucide Icons (clean icons)
- Radix UI (accessible components)
- Real-time dashboards (WebSocket or polling)

### Deployment
- Node.js + Express on each server
- PM2 for process management
- Nginx for reverse proxy
- PostgreSQL 14+ on each server
- Let's Encrypt for SSL

## Success Metrics

- ✅ All 17 isolation tests passing
- ✅ Zero cross-company data visible
- ✅ 99.5% uptime
- ✅ API response time < 200ms (p95)
- ✅ 4-company deployment with 0 downtime
- ✅ 0 security vulnerabilities
- ✅ Customer UAT approved
- ✅ Monitoring shows all systems green

