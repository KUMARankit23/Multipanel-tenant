# Team Briefing — What You're Building

**Date:** January 2024  
**Project:** Multi-Company Loan Management Platform  
**Duration:** 10 weeks  
**Team Size:** 5 people  
**Go-Live Date:** Week 10  
**Companies to Launch:** 4 initially, designed for 100+

---

## What You're Building

A **production-grade, multi-company, fully isolated SaaS platform** for managing employee loans across multiple corporate clients.

### Three User Roles

```
1. SUPER ADMIN
   └─ Manages all companies globally
   └─ Sees all metrics & audit logs
   └─ Can provision new companies (automated)
   └─ Portal: https://admin.yourdomain.com

2. COMPANY STAFF (Admin/Manager/Officer)
   └─ Reviews and approves/rejects employee loan applications
   └─ Manages documents & reports
   └─ Cannot see any other company's data
   └─ Portal: https://company1.yourdomain.com

3. EMPLOYEE (Customer)
   └─ Applies for loans
   └─ Uploads documents
   └─ Tracks application status
   └─ Cannot see any other employee's data
   └─ Portal: https://company1.yourdomain.com (same, role-based)
```

### Security Model

```
🔒 COMPLETE ISOLATION

Company 1: Database (co1_db)    Database User (co1_user)    API (port 5001)
           ↕                     ↕                            ↕
           PostgreSQL            OS-level auth               Express/Node
           (cannot cross)        (cannot cross)              (JWT token-based)

Company 2: Database (co2_db)    Database User (co2_user)    API (port 5002)
           ↕                     ↕                            ↕
           PostgreSQL            OS-level auth               Express/Node
           (cannot cross)        (cannot cross)              (JWT token-based)

Company 3, 4... (same pattern)

RESULT: Company 1 cannot access ANY data from Company 2–4
        - Not at database level (permissions denied)
        - Not at API level (JWT tokens are company-specific)
        - Not at application level (company_id from .env, not request)
        
        This is THREE-LAYER security. All three must fail for a breach to occur.
```

---

## The 10-Week Plan (One Line Per Week)

| Week | What | Why | Owner |
|---|---|---|---|
| 1 | Verify infrastructure, deploy SSL, test isolation baseline | Foundation | DevOps + PM |
| 2 | Provision Company 1 manually, run all isolation tests | Proof of concept | Full-stack + QA |
| 3–5 | Build provisioning engine (automate Companies 2–4) | Scale without manual work | Backend |
| 6 | Deploy monitoring (Prometheus + Grafana, health checks) | Observability | DevOps |
| 7–8 | Automated backups + disaster recovery testing | Data protection | DevOps |
| 9 | Security hardening (pen-test, DAST scan, TLS audit) | Third-party validation | DevOps + Security |
| 10 | UAT with client, production cutover | Go-live | QA + DevOps |

---

## What Each Team Builds

### DevOps (4–5 hours/week across 10 weeks)
- ✓ Verify production infrastructure (SSH, cPanel/WHM, PostgreSQL)
- ✓ Deploy HTTPS/SSL for all 5 domains
- ✓ Test database-level isolation
- ✓ Deploy Nginx reverse proxy (rate limiting, security headers)
- ✓ Create Company 1 database
- ✓ Build provisioning scripts (cPanel account creation, DB setup, deployment)
- ✓ Deploy Prometheus + Grafana for monitoring
- ✓ Implement automated backup scripts
- ✓ Manage production cutover

### Backend (3 weeks full-time, then 3 hours/week)
- ✓ Deploy Company 1 API manually
- ✓ Build provisioning engine (10-step job execution)
  - Step 1: Create cPanel account via WHM API
  - Step 2: Create database
  - Step 3: Create database user (OS-level isolation)
  - Step 4: Grant privileges (DB-level isolation)
  - Step 5: Generate .env file
  - Step 6: Run database migrations
  - Step 7: Seed demo data
  - Step 8: Build React frontend
  - Step 9: Deploy to cPanel
  - Step 10: Health check
- ✓ Add health endpoints to all APIs
- ✓ Implement backup/restore endpoints
- ✓ Support security audit

### Frontend (2 weeks full-time, then 2 hours/week)
- ✓ Deploy Company 1 web manually
- ✓ Test login & dashboard with demo data
- ✓ Build ProvisionCompany.jsx page (form + real-time progress tracking)
- ✓ Add monitoring dashboard to control-web
- ✓ Support UAT

### QA (2 weeks full-time, then ongoing)
- ✓ Build isolation test suite (CT-01 to CT-17)
  - Token validation, database permissions, API access, URL guessing, etc.
- ✓ Run tests against Company 1, verify 100% pass
- ✓ Test provisioning automation (2, 3, 4 provision successfully)
- ✓ Test failure scenarios (step 5 fails → rollback works)
- ✓ Verify monitoring alerts work
- ✓ Verify backup restores work
- ✓ Run security scans (DAST, TLS, secrets)
- ✓ Lead UAT with client

### Project Manager (2 hours/week + key moments)
- ✓ Lock 5 critical decisions with client (Week 1)
- ✓ Daily standup facilitation
- ✓ Risk management & escalation
- ✓ Communication with client
- ✓ Go-live coordination (Week 10)

---

## Critical Success Factors

### Factor 1: Isolation Must Be Airtight
**Why?** If Company 1's staff can see Company 2's customer data, it's a breach. This is your #1 security obligation.

**How we guarantee it:**
- Database-level isolation (co1_user cannot access co2_db, OS rejects it)
- API-level isolation (Company 1 API rejects Company 2 tokens)
- Application-level isolation (company_id from .env, not from request)
- Automated tests (CT-01 to CT-17) verify it every deployment

**Your role:** QA runs these tests. If ANY test fails, you report it immediately. Backend/DevOps fixes it. You re-test.

### Factor 2: No Shortcuts on Security
**Why?** Customers are trusting us with employee salary data, personal loans, ID documents. A breach is a legal/financial disaster.

**How we guarantee it:**
- HTTPS encryption for all traffic (TLS 1.2+, strong ciphers)
- JWT tokens (not sessions, not cookies)
- bcrypt password hashing (cost 12)
- Rate limiting on auth endpoints (3 login attempts per minute)
- Backups encrypted + off-site
- Security audit before go-live

**Your role:** Everyone maintains this standard. Report shortcuts immediately.

### Factor 3: Provisioning Engine Must Be Idempotent
**Why?** If a step fails mid-way, we must be able to retry without duplicating resources or leaving orphans.

**How we guarantee it:**
- Each step checks if already complete
- If complete, skip (don't re-do)
- If failed, re-run (or rollback + restart)
- All steps logged for audit

**Your role:** Backend builds this carefully. QA tests failure scenarios extensively.

### Factor 4: Monitoring Must Be Proactive
**Why?** We won't know about outages until customers call unless we monitor.

**How we guarantee it:**
- Health check every 60 seconds per company
- Prometheus metrics on all APIs
- Grafana dashboards visible 24/7
- Slack alerts for: down (2 failures), high error rate (>5%), latency spike (>3s)

**Your role:** DevOps/Ops team checks Grafana daily. Alerts are taken seriously.

### Factor 5: Backups Are Mandatory Before Go-Live
**Why?** A database crash without backups = all customer data lost forever.

**How we guarantee it:**
- Nightly full database dumps (encrypted)
- 4-hourly incremental dumps
- Off-site storage (AWS S3)
- Restore test monthly (restore Company 1, verify data, verify Company 2 unaffected)
- RPO ≤ 4 hours, RTO ≤ 4 hours

**Your role:** DevOps automates this. QA tests it. Everyone believes backups work.

---

## The Three Biggest Risks

### Risk 1: Infrastructure Doesn't Exist
**What if?** Production server doesn't have cPanel/WHM, or PostgreSQL isn't installed.
**Impact:** Week 1 is blocked. Entire timeline slips.
**Mitigation:** Verify infrastructure Day 1 (Monday morning). It either exists or we stop.

### Risk 2: Isolation is Broken
**What if?** Database or API isolation is leaky, and we don't catch it until production.
**Impact:** Customer data breach. Legal liability. Platform shutdown.
**Mitigation:** CT-01 to CT-17 tests must all pass. 100% pass rate. Every deployment.

### Risk 3: We Automate Too Early
**What if?** We automate provisioning before Company 1 works manually.
**Impact:** We automate a broken process. Companies 2–4 are all broken.
**Mitigation:** Company 1 manual provisioning is done and tested completely. Only then do we automate.

---

## Definitions

**"Isolation is working"** = 
- Company 1 token works at Company 1 API (200 OK)
- Company 1 token fails at Company 2 API (401 Unauthorized)
- Company 1 user cannot guess Company 2 app IDs (404 Not Found)
- Company 1 DB user cannot read Company 2 database (permission denied)
- All 17 CT tests pass

**"Provisioning is automated"** = 
- Super Admin clicks "Provision Company 2"
- System executes all 10 steps automatically
- Company 2 is live & healthy in 5 minutes
- Isolation tests still pass
- If a step fails, rollback is automatic

**"Go-live ready"** = 
- All 4 companies deployed
- All isolation tests pass
- Monitoring live & alerting works
- Backups automated & restore tested
- Security audit passed
- UAT complete & client signed off

---

## Weekly Rhythms

### Monday 10:00 AM — Team Standup (10 minutes)
```
Each person answers:
1. What did you complete last week?
2. What are you doing this week?
3. What's blocking you?
4. Is isolation still working? (QA checks one test manually)
5. Any concerns?
```

### Wednesday 2:00 PM — DevOps Sync (if needed)
```
DevOps reports:
- Infrastructure health
- SSL certificate status
- Database backup status
- Monitoring alerts (if any)
```

### Friday 4:00 PM — Week Review (15 minutes)
```
1. Did we complete the week's priority?
2. Are we on track for next week?
3. Any adjustments needed?
4. Confirm next week's priorities
```

---

## Communication Channels

- **Blockers**: Post to #engineering immediately (don't wait for standup)
- **Questions**: Post to #engineering (or ask your manager)
- **Security concerns**: Escalate to tech lead immediately
- **Isolation broken**: Code red — call all-hands (email + Slack)
- **Asking for help**: Post with context (what are you doing, what went wrong, what have you tried)

---

## Rules of the Road

### Rule 1: Isolation is Sacred
- Never compromise isolation for convenience
- If something would break isolation, we don't do it
- Test isolation before and after every change

### Rule 2: No Skipping Weeks
- Each week has a purpose
- Skipping a week means disaster later
- Trust the plan

### Rule 3: Verify Before Moving Forward
- Company 1 works manually → then automate
- Automation works → then we add Companies 2–4
- Monitoring works → then we can go live
- Backups work → then we can trust production

### Rule 4: Write It Down
- Decisions documented (Git commits with messages)
- Test results logged (CSV, JSON, screenshots)
- Issues tracked (GitHub/Jira)
- Runbooks written before go-live

### Rule 5: Security First, Features Second
- Encryption is not optional
- Backups are not optional
- Testing is not optional
- Monitoring is not optional

---

## Success Metrics

### By End of Week 1
- ✓ Infrastructure verified
- ✓ 5 decisions locked
- ✓ SSL deployed & working
- ✓ Database isolation baseline established

### By End of Week 2
- ✓ Company 1 fully operational
- ✓ All isolation tests pass (CT-01 to CT-17)
- ✓ Ready to automate

### By End of Week 5
- ✓ Companies 1–4 all deployed automatically
- ✓ Zero manual provisioning required
- ✓ Can provision Company 5 in 5 minutes

### By End of Week 10
- ✓ 4 companies live in production
- ✓ Monitoring, alerts, backups all working
- ✓ Security audit passed
- ✓ Zero downtime, zero data loss during cutover
- ✓ Ops team trained and ready

---

## Your Commitment

By joining this project, you're committing to:

1. **Being on time** — Standups at scheduled times
2. **Communication** — Reporting blockers immediately, not waiting
3. **Quality** — Tests must pass before declaring done
4. **Security** — Isolation is non-negotiable
5. **Ownership** — Taking responsibility for your part
6. **Learning** — Understanding the full system, not just your piece
7. **Support** — Helping teammates when they're stuck

---

## The Bigger Picture

This platform will:
- Serve 4 companies initially (Alpha, Beta, Gamma, Delta)
- Handle 200+ employees across all companies
- Process 100+ loan applications in the first month
- Store sensitive financial & personal data securely
- Run 24/7 with <1% downtime
- Scale to 100+ companies without re-architecting

This is not a hobby project. This is production software handling real data for real businesses.

When you deploy it to production, 200+ employees will be logging in and trusting their sensitive information to your code.

Build it right.

---

## Questions Before We Start?

Ask them now. In your first meeting, clarify:

1. Do you understand the isolation model?
2. Do you know your role and responsibilities?
3. Do you have access to the tools/servers you need?
4. Do you have 10 weeks available?
5. Do you have any concerns about the timeline or approach?

---

## Let's Ship

You have everything you need:
- ✓ A clear 10-week plan
- ✓ Detailed checklists
- ✓ The platform code (already written)
- ✓ A skilled team
- ✓ Client commitment

Week 1 starts Monday. You've got this.

Let's build something great. 🚀

---

