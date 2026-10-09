# Production Priority — What to Build First

**TL;DR:** Read the numbers 1–10. Do them in order. Each number is one week or less.

---

## Priority 1: Verify Infrastructure (Week 1 — This Week)

**Owner:** DevOps (4–5 hours per day)

```
BEFORE YOU START ANYTHING ELSE:
[ ] Can you SSH to the server?
[ ] Is cPanel/WHM installed?
[ ] Is PostgreSQL running?
[ ] Can you create a database?
[ ] Are ports 80, 443, 22 open?

IF ANY OF THESE FAIL → STOP AND FIX
```

**Why first?** The entire platform runs on this infrastructure. If it doesn't exist, nothing else works.

**Success:** You can SSH, create a database, and all ports respond.

---

## Priority 2: Lock Five Decisions (Week 1 — Monday)

**Owner:** Project Manager (1–2 hours)

Get written client sign-off on:

```
D-1:  VPS/dedicated + cPanel/WHM?       [ ] YES  [ ] NO  [ ] DEFER
D-2:  Database-per-company model?       [ ] YES  [ ] NO  [ ] DEFER
D-11: cPanel Pro tier for 5+ companies? [ ] YES  [ ] NO  [ ] DEFER
D-3:  Staff get cPanel access?          [ ] YES  [ ] NO  [ ] DEFER
D-13: Store WHM passwords or sessions?  [ ] STORE  [ ] SESSIONS
```

**Why second?** Architecture depends on these. Can't proceed if decisions change.

**Success:** All 5 signed off. No ambiguity.

---

## Priority 3: Deploy HTTPS/SSL (Week 1 — Tue–Wed)

**Owner:** DevOps (1–2 hours)

```
[ ] Register all 5 domains
[ ] Run Let's Encrypt provisioning script
[ ] Deploy Nginx reverse proxy config
[ ] Verify all domains respond with HTTPS
[ ] Test SSL certificates are A+ grade

https://admin.yourdomain.com/             → ✓ 200 OK
https://company1.yourdomain.com/          → ✓ 200 OK
https://company2.yourdomain.com/          → ✓ 200 OK
https://company3.yourdomain.com/          → ✓ 200 OK
https://company4.yourdomain.com/          → ✓ 200 OK
```

**Why?** All traffic must be encrypted. This is a blocking dependency for everything else.

**Success:** All five domains respond with HTTPS, SSL Labs gives A+ grade.

---

## Priority 4: Test Database Isolation (Week 1 — Thu)

**Owner:** DevOps (2–3 hours)

```
ISOLATION TEST AT DATABASE LEVEL:

1. Create test_co1_db   and   test_co2_db
2. Create test_co1_user and   test_co2_user
3. Grant test_co1_user access ONLY to test_co1_db
4. Grant test_co2_user access ONLY to test_co2_db

TEST:
[ ] test_co1_user can read test_co1_db               → ✓ SUCCESS
[ ] test_co1_user CANNOT read test_co2_db            → ✓ SUCCESS (permission denied)
[ ] Database-level isolation works at the OS level   → ✓ CONFIRMED
```

**Why?** This is the foundation of your security model. If this doesn't work, the entire platform is compromised.

**Success:** Database isolation verified and documented.

---

## Priority 5: Provision Company 1 Manually (Week 2)

**Owner:** Full-stack engineer (3–4 hours)

Create Company 1 from scratch, step-by-step:

```
[ ] Create co1_db database
[ ] Create co1_user with access only to co1_db
[ ] Deploy Company 1 API on port 5001
[ ] Build and deploy Company 1 web frontend
[ ] Test: Customer login works
[ ] Test: Staff login works
[ ] Test: Dashboard displays without errors
[ ] Test: Can create a loan application

URL: https://company1.yourdomain.com
Login: customer1@company1.com / Password@123
✓ Dashboard loads without errors
```

**Why?** This proves the manual process works before we automate it.

**Success:** Company 1 is live, fully functional, and accessible.

---

## Priority 6: Run Isolation Tests (Week 2)

**Owner:** QA (4 hours)

Run tests CT-01 to CT-17 to verify:

```
AUTOMATED TEST SUITE: npm run test:isolation

[ ] CT-01: Company 1 token works at Company 1 API
[ ] CT-02: Company 1 token rejected at (non-existent) Company 2 API
[ ] CT-03: Company 1 user cannot guess Company 2 app IDs
[ ] CT-04: Company 1 DB user cannot read Company 2 DB
[ ] ...
[ ] CT-17: No cross-company data visible anywhere

RESULT: All 17 tests must PASS
```

**⚠️ GATE:** If any test fails, **DO NOT PROCEED**. Fix isolation before moving forward.

**Why?** This proves no company can see another company's data. This is your security guarantee.

**Success:** All CT-01 to CT-17 pass. Document results. Get sign-off.

---

## Priority 7: Build Provisioning Engine (Weeks 3–5)

**Owner:** Backend engineer (3 weeks)

Automate the 10 steps Company 1 took manually:

```
Step 1:  Create cPanel account         ← Automate
Step 2:  Create database               ← Automate
Step 3:  Create database user          ← Automate
Step 4:  Grant database privileges     ← Automate
Step 5:  Generate .env file            ← Automate
Step 6:  Run database migrations       ← Automate
Step 7:  Seed demo data                ← Automate
Step 8:  Build React frontend          ← Automate
Step 9:  Deploy to cPanel              ← Automate
Step 10: Health check                  ← Automate

RESULT: Super Admin clicks "Provision Company 2" button → Fully provisioned in 5 minutes
```

**Why?** Enables scaling from 1 company to 5 without manual work.

**Success:** 
- Provisioning engine built
- Company 2 provisions 100% automatically
- Company 3 provisions 100% automatically
- All isolation tests still pass
- Rollback works if a step fails

---

## Priority 8: Set Up Monitoring (Week 6)

**Owner:** DevOps (2–3 days)

Deploy observability stack:

```
WHAT TO BUILD:
[ ] Prometheus scraping all APIs
[ ] Grafana dashboards per company
[ ] Health endpoints on all APIs (GET /health)
[ ] Alerts to Slack (company down, high error rate, etc.)

RESULT: You can SEE what's happening at any time
        You get ALERTED immediately if something breaks
```

**Why?** Operations team must see what's happening in production.

**Success:** 
- Prometheus collecting metrics
- Grafana dashboards showing all companies
- Alerts configured in Slack
- Test alert: simulate company outage, verify alert fires

---

## Priority 9: Implement Backups (Weeks 7–8)

**Owner:** DevOps (2–3 days)

Automated backup and disaster recovery:

```
[ ] Nightly database backups (4-hourly dumps)
[ ] Encryption of all backups
[ ] Upload to off-site storage (AWS S3)
[ ] Test restore: restore Company 1 from yesterday's backup
[ ] Verify: Company 2 data untouched by Company 1 restore

RESULT: If production breaks, you can restore in < 4 hours
        Each company's data is isolated even in backups
```

**Why?** Before any real data goes live, you need disaster recovery capability.

**Success:**
- Backups run on schedule
- Restore test passes
- RPO/RTO targets documented and met

---

## Priority 10: Security Hardening (Week 9)

**Owner:** Security + DevOps (2–3 days)

Final security checks before go-live:

```
[ ] Run isolation tests again (CT-01 to CT-17) — must all pass
[ ] DAST scan (OWASP ZAP) — no critical vulns
[ ] TLS configuration — A+ grade on SSL Labs
[ ] No secrets in git history — 0 secrets found
[ ] Code review — all suspicious patterns reviewed

RESULT: Platform is secure and ready for customers
```

**Why?** Before go-live, you need third-party validation that the platform is secure.

**Success:**
- All 17 isolation tests pass
- No DAST findings
- TLS is A+
- No secrets leaked
- Pen-test passed (optional but recommended)

---

## Priority 11: UAT & Go-Live (Week 10)

**Owner:** QA + DevOps (2 days)

Customer acceptance testing + production cutover:

```
UAT TESTING:
[ ] Customer can apply for loan at Company 1
[ ] Company 2 staff CANNOT see Company 1 application
[ ] Staff can approve/reject applications
[ ] Notifications work correctly
[ ] Reports generate without errors
[ ] Client signs off: "READY FOR PRODUCTION"

CUTOVER:
[ ] Deploy Control API
[ ] Verify health endpoints
[ ] Deploy Company 1 (canary)
[ ] Run isolation tests in production
[ ] Deploy Companies 2, 3, 4
[ ] Final verification
[ ] 🎉 Go-live

RESULT: 4 companies live, 0 downtime, 0 data loss
```

**Why?** Final gate before customers use the platform.

**Success:** All companies live, healthy, and isolated.

---

## The Critical Path (Show This to Your Boss)

```
Week 1:  Infrastructure + SSL + Isolation baseline ⬜⬜⬜
Week 2:  Company 1 manual provision + test ⬜⬜⬜
Week 3:  Provisioning engine part 1 ⬜⬜⬜
Week 4:  Provisioning engine part 2 ⬜⬜⬜
Week 5:  Provisioning engine part 3 + test ⬜⬜⬜
Week 6:  Monitoring setup ⬜⬜⬜
Week 7:  Backups setup ⬜⬜⬜
Week 8:  Backups testing ⬜⬜⬜
Week 9:  Security hardening ⬜⬜⬜
Week 10: UAT + Go-live ⬜⬜⬜

TOTAL: 10 weeks
TEAM: 5 people (Backend, Frontend, DevOps, QA, PM)
COMPANIES: 4 live on day 70
CUSTOMERS: Ready to onboard immediately
```

---

## Do NOT Skip Any Priority

❌ **Do NOT skip isolation testing**
- If you do, Company 1 data could leak to Company 2
- This is a breach. This is bad.

❌ **Do NOT deploy without HTTPS**
- If you do, customer passwords are transmitted in plaintext
- This violates every security standard.

❌ **Do NOT provision more companies before provisioning engine is automated**
- If you do, you'll be provisioning manually forever
- You can't scale to Company 5, 6, 7.

❌ **Do NOT go live without monitoring**
- If you do, you won't know when something breaks
- Customers will report it before you do.

❌ **Do NOT go live without backups**
- If you do, a database crash means all customer data is gone
- Unrecoverable.

---

## What Success Looks Like

### Day 1 (End of Week 10)
```
✓ Super Admin portal runs on https://admin.yourdomain.com
✓ Company 1 portal runs on https://company1.yourdomain.com
✓ Company 2 portal runs on https://company2.yourdomain.com
✓ Company 3 portal runs on https://company3.yourdomain.com
✓ Company 4 portal runs on https://company4.yourdomain.com
✓ All encryption (HTTPS/TLS 1.2+)
✓ All isolation tests pass (CT-01 to CT-17)
✓ Monitoring shows all APIs healthy
✓ Backups running and tested
✓ 0 security vulnerabilities
```

### Day 10 (First customers)
```
✓ 4 companies onboarded
✓ 100+ employees registered
✓ 20+ loan applications submitted
✓ 10+ approvals/rejections
✓ 0 downtime
✓ 0 data loss
✓ 0 cross-company data leaks
✓ Ops team handling everything
```

### Month 1
```
✓ Company 5 provisioned (fully automated)
✓ 200+ employees
✓ 100+ applications
✓ System stable & scaling
✓ Backup restores tested monthly
✓ 0 security incidents
```

---

## Your Team's Job

| Role | Week 1 | Weeks 2–5 | Weeks 6–8 | Week 9 | Week 10 |
|---|---|---|---|---|---|
| DevOps | Infra + SSL + isolation | Support | Monitoring + backups | Hardening | Go-live |
| Backend | — | Company 1 + provisioning | — | — | On-call |
| Frontend | — | Company 1 web + provision UI | — | — | UAT |
| QA | Isolation tests | Run tests | Verify backups | Security scan | UAT + go-live |
| PM | Lock 5 decisions | Track progress | Track progress | Coordinate | Announce |

---

## How to Use This Document

1. **Print it** and put it on your team's wall
2. **Each week**, you move one priority forward
3. **Never skip** a priority (they're in order for a reason)
4. **Each priority must 100% complete** before moving to the next one
5. **If you're blocked**, escalate immediately to your tech lead
6. **If a team member is stuck**, the team helps them unstuck

---

## The Next 24 Hours

```
TODAY:
[ ] All team members read QUICK_START.md
[ ] DevOps starts Week 1 infrastructure verification
[ ] PM schedules client call to lock 5 decisions
[ ] QA reads isolation testing requirements

TOMORROW:
[ ] DevOps reports infrastructure status
[ ] PM gets client sign-off on 5 decisions
[ ] QA starts building isolation test suite

BY END OF WEEK:
[ ] Infrastructure verified ✓
[ ] Decisions locked ✓
[ ] SSL deployed ✓
[ ] Database isolation tested ✓
[ ] Team ready for Week 2
```

---

## Questions?

- **"What goes in which folder?"** → See FOLDER_STRUCTURE.md
- **"What should I be building this week?"** → See IMPLEMENTATION_ROADMAP.md
- **"What's my daily checklist?"** → See WEEK1_CHECKLIST.md
- **"I need quick answers"** → See QUICK_START.md

---

