# 👥 TEAM DEPLOYMENT GUIDE
## Who Does What, When & How

---

## 🎯 Your Team

| Role | Hours/Week | Responsibilities |
|------|-----------|------------------|
| **DevOps Lead** | 25h | Infrastructure, deployment, monitoring, backups |
| **Backend Engineer** | 10h | API deployment, database migrations, testing |
| **Frontend Engineer** | 8h | Build & deploy React frontends |
| **QA Engineer** | 15h | Testing, isolation tests, UAT coordination |
| **Project Manager** | 10h | Timeline tracking, stakeholder comms, sign-offs |

**Total: ~68 person-hours = 1 week with this team**

---

## 📅 WEEK-BY-WEEK BREAKDOWN

### WEEK 1: INFRASTRUCTURE & SETUP
**Goal: Get VPS ready, databases created, SSL deployed**

#### DevOps Lead (Primary Owner) — 15 hours
```
Day 1 (5h):
[ ] SSH to VPS & verify infrastructure
    - cPanel/WHM working?
    - PostgreSQL running?
    - Ports open?
    - Resources sufficient?
    - Document findings in INFRASTRUCTURE_STATUS.txt

[ ] Buy and configure 5 domains
    - Register domains (or use existing)
    - Create 5 cPanel accounts
    - Point DNS records
    - Verify DNS resolution

Day 2 (5h):
[ ] Create 5 PostgreSQL databases
    - Create control_db + control_user
    - Create co1_db + co1_user
    - Create co2_db + co2_user
    - Create co3_db + co3_user
    - Create co4_db + co4_user
    - Test each connection

[ ] Deploy SSL/HTTPS
    - Generate Let's Encrypt certificates (all 5 domains)
    - Configure Nginx reverse proxy
    - Test HTTPS on all 5 domains
    - Verify SSL Labs grade = A+

Day 3 (5h):
[ ] Setup Nginx reverse proxy
    - Routes http://localhost:3000 → admin.yourdomain.com
    - Routes http://localhost:3001 → company1.yourdomain.com
    - ... repeat for companies 2-4
    - Test all routes

[ ] Create .env files
    - control-api/.env (DATABASE_URL, JWT_SECRET, etc.)
    - company-api/.env.company1-4 (unique per company)
    - store securely (NOT in git)

Deliverables:
✅ INFRASTRUCTURE_STATUS.txt (all green)
✅ 5 domains with HTTPS working
✅ 5 databases created and tested
✅ Nginx reverse proxy configured
✅ All .env files created
```

#### Backend Engineer (Support) — 3 hours
```
Day 3 (3h):
[ ] Review DevOps .env files
    - Check DATABASE_URLs are correct
    - Check JWT_SECRETs are strong
    - Check ALLOWED_ORIGINS are set
    - Approve for deployment
```

#### Project Manager (Comms) — 2 hours
```
Day 1 (2h):
[ ] Get customer approval on:
    - VPS hosting choice
    - Domain names
    - Timeline (1 week deployment)
[ ] Schedule daily standup (15 min, 10am)
[ ] Create Slack channel #production-deployment
[ ] Share PRODUCTION_QUICK_START.md with team
```

---

### WEEK 2: DEPLOY CONTROL PLANE & COMPANY 1

**Goal: Get Control API + Company 1 API running**

#### DevOps Lead — 8 hours
```
Day 1 (3h):
[ ] Deploy Control API
    - npm install
    - npm run migrate (creates tables)
    - npm run seed (creates super admin)
    - pm2 start on port 4000
    - Test: curl https://admin.yourdomain.com/api/health

[ ] Setup PM2 process management
    - All processes auto-restart on crash
    - All processes auto-start on server reboot
    - Logs going to /var/log/pm2/

Day 2 (3h):
[ ] Monitor & debug any deployment issues
    - pm2 logs control-api
    - ps aux | grep node
    - lsof -i :4000
    - Fix errors before moving on

Day 3 (2h):
[ ] Prepare for Company 1 API deployment
    - Review company-api/.env.company1
    - Verify database co1_db is ready
    - Dry-run the migration
```

#### Backend Engineer (Primary Owner) — 5 hours
```
Day 1 (3h):
[ ] Deploy Company 1 API
    - cd /home/co1/loan-platform/company-api
    - npm install
    - npm run migrate --company 1
    - npm run seed:company (demo data)
    - pm2 start on port 5001
    - Test: curl https://company1.yourdomain.com/api/health

Day 2 (2h):
[ ] Debug any deployment issues
    - Check database connection
    - Check JWT token generation
    - Test login endpoint
    - Verify demo data seeded correctly

Review:
- Authentication works (POST /api/auth/login)
- Endpoints protected (GET /api/applications)
- Data isolation (Company 1 only sees Co1 data)
```

#### Frontend Engineer (Support) — 2 hours
```
Day 2 (2h):
[ ] Review Control Web .env configuration
[ ] Review Company 1 Web .env configuration
[ ] Prepare React build process
[ ] Create build deployment script
```

#### QA Engineer (Prep) — 3 hours
```
Day 1 (1h):
[ ] Create isolation test suite starter
[ ] Research testing tools (Jest, Supertest, etc.)
[ ] Plan test execution

Day 2 (1h):
[ ] Create test fixtures & test data

Day 3 (1h):
[ ] Setup test automation
```

#### Project Manager — 3 hours
```
Daily (15 min):
[ ] Run standup (all hands, 10am Slack)
[ ] Track blockers & risks
[ ] Unblock team members

Deliverables:
✅ Standup notes
✅ DEPLOYMENT_STATUS_DAY_1-5.txt (daily update)
✅ Blockers list & escalations
```

---

### WEEK 3: DEPLOY COMPANIES 2, 3, 4 & FRONTENDS

**Goal: All 4 company APIs + all 5 frontends deployed**

#### DevOps Lead — 6 hours
```
Day 1-2 (4h):
[ ] Repeat Company 1 deployment for Companies 2, 3, 4
    - Create .env files (ports 5002, 5003, 5004)
    - Run migrations
    - Seed demo data
    - Start with pm2
    - Test health endpoints

Day 3 (2h):
[ ] Monitor all 4 company APIs
    - All health endpoints returning 200 OK?
    - All databases connected?
    - All ports responding?
    - Document status

Deliverables:
✅ All 4 company APIs running
✅ curl output for all health endpoints
```

#### Backend Engineer — 3 hours
```
Support DevOps:
[ ] Debug any deployment issues
[ ] Verify database migrations
[ ] Test API endpoints on each company
```

#### Frontend Engineer (Primary Owner) — 10 hours
```
Day 1 (3h):
[ ] Deploy Control Web
    - Build React app
    - Create production build
    - Deploy to /home/admin/public_html/
    - Test: https://admin.yourdomain.com
    - Verify authentication works
    - Test: Can log in as admin@platform.com?

Day 2-3 (5h):
[ ] Deploy Company Webs (1, 2, 3, 4)
    - Build React app for each company
    - Deploy to respective public_html/
    - Test: https://company1.yourdomain.com
    - Verify authentication works
    - Test: Can log in as company admin?

Day 4 (2h):
[ ] Debug any issues
    - API connectivity?
    - Authentication?
    - UI rendering?

Deliverables:
✅ All 5 frontends deployed & accessible
✅ All authentication flows working
```

#### QA Engineer — 4 hours
```
Day 1 (1h):
[ ] Setup test environment

Day 2 (2h):
[ ] Run isolation tests CT-01 to CT-17
    - Document results
    - Identify any failures

Day 3 (1h):
[ ] Report findings
```

#### Project Manager — 2 hours
```
[ ] Daily standups
[ ] Status updates
[ ] Risk escalations
```

---

### WEEK 4: TESTING & HARDENING

**Goal: All isolation tests pass, monitoring configured, backups tested**

#### QA Engineer (Primary Owner) — 12 hours
```
Day 1 (4h):
[ ] Run full isolation test suite (CT-01 to CT-17)
    - Expected: 17/17 PASS
    - If any fail: escalate to backend engineer
    - Document all results

Day 2 (4h):
[ ] UAT coordination
    - Prepare test cases for customer
    - Create user accounts for testing
    - Document expected behaviors

Day 3 (4h):
[ ] Continue UAT with customer
    - Observe customer testing
    - Note any issues
    - Verify data isolation
    - Get sign-off

Deliverables:
✅ ISOLATION_TEST_RESULTS.txt (all PASS)
✅ UAT_CHECKLIST_SIGNED.txt
✅ Zero blocking issues
```

#### DevOps Lead — 8 hours
```
Day 1 (2h):
[ ] Deploy Prometheus + Grafana
    - Metrics scraping from all 5 APIs
    - Dashboards created
    - Alerts configured

Day 2 (2h):
[ ] Deploy backup automation
    - Nightly database dumps
    - Encryption enabled
    - Off-site storage (S3)
    - Test restore

Day 3 (2h):
[ ] Security hardening
    - OWASP ZAP scan
    - TLS configuration A+ grade check
    - Secret leaks in git? (should be 0)

Day 4 (2h):
[ ] Prepare for go-live
    - Final health checks
    - Runbook creation
    - On-call setup

Deliverables:
✅ Monitoring configured
✅ Backups tested
✅ Security scan clean
✅ Runbooks written
```

#### Backend Engineer — 2 hours
```
Day 1 (2h):
[ ] Support any debugging
    - Review isolation test failures (if any)
    - Debug any API issues
```

#### Frontend Engineer (Support) — 1 hour
```
Day 1 (1h):
[ ] Verify all frontends still responsive
```

#### Project Manager — 3 hours
```
[ ] Daily standups
[ ] Status updates
[ ] Prepare go-live announcement
```

---

### WEEK 5: GO-LIVE

**Goal: Everything deployed, tested, customer approved, LAUNCH**

#### DevOps Lead (Primary Owner) — 4 hours
```
Day 1 (1h):
[ ] Final infrastructure checks
    - All services running?
    - All databases online?
    - All health endpoints 200 OK?
    - Monitoring showing green?

Day 2 (2h):
[ ] Go-live execution
    - Deploy to production
    - Monitor first 2 hours carefully
    - Be ready to rollback if needed

Day 3 (1h):
[ ] Post-go-live verification
    - All systems stable?
    - Customers can log in?
    - Data looks correct?
    - No errors in logs?
```

#### Entire Team (Support) — 4 hours each
```
Days 2-3 (2h each):
[ ] On-call for production issues
[ ] Monitor dashboards
[ ] Be ready to escalate
[ ] Document any incidents
```

#### Project Manager (Comms) — 3 hours
```
Day 1 (1h):
[ ] Customer communication
    - Platform is live
    - Teams are on standby
    - First week is critical

Day 2 (1h):
[ ] Daily standup & monitoring

Day 3 (1h):
[ ] Post-launch retrospective
    - What went well?
    - What could be better?
    - Lessons learned?
```

---

## 📋 DAILY STANDUP TEMPLATE

**Time:** 10 AM (15 minutes)
**Attendees:** DevOps, Backend, Frontend, QA, PM
**Format:**

```
1. WHAT WE COMPLETED YESTERDAY
   - [DevOps]: Deployed Control API
   - [Backend]: Company 1 API running
   - [Frontend]: Building React apps
   - [QA]: Setup test environment
   - [PM]: Got customer approval

2. WHAT WE'RE DOING TODAY
   - [DevOps]: Deploy Company 1 API
   - [Backend]: Debug any issues
   - [Frontend]: Build frontends
   - [QA]: Run isolation tests
   - [PM]: Track timeline

3. BLOCKERS / RISKS
   - Database connection slow? (DevOps investigating)
   - JWT token validation? (Backend debugging)
   - Build size large? (Frontend optimizing)

4. GO/NO-GO FOR NEXT PHASE
   - DevOps: GO (everything on track)
   - Backend: GO (APIs working)
   - Frontend: CAUTION (still building)
   - QA: GO (tests ready)
   - PM: GO (timeline good)
```

---

## ✅ SIGN-OFF CHECKLIST

### End of Week 1
**DevOps Must Approve:**
- [ ] Infrastructure verified
- [ ] Databases created and tested
- [ ] SSL/HTTPS working on all 5 domains
- [ ] .env files secure

**Sign:** _______________________ (DevOps Lead)

### End of Week 2
**Backend Must Approve:**
- [ ] Control API deployed
- [ ] Company 1 API deployed
- [ ] Authentication working
- [ ] Demo data seeded

**Sign:** _______________________ (Backend Engineer)

### End of Week 3
**Frontend Must Approve:**
- [ ] All 5 frontends deployed
- [ ] All login flows working
- [ ] No console errors
- [ ] Responsive on all screen sizes

**Sign:** _______________________ (Frontend Engineer)

### End of Week 4
**QA Must Approve:**
- [ ] All 17 isolation tests passing
- [ ] UAT completed
- [ ] Customer sign-off received
- [ ] Zero blocking issues

**Sign:** _______________________ (QA Engineer)

### End of Week 5
**Project Manager Must Approve:**
- [ ] Timeline met
- [ ] Budget OK
- [ ] All sign-offs collected
- [ ] Ready for go-live

**Sign:** _______________________ (Project Manager)

---

## 🚨 ESCALATION PATH

If a blocker is discovered:

```
QA finds: "Isolation test fails"
    ↓
QA → Backend Engineer (5 min response)
    ↓
Backend → DevOps (if database issue)
    ↓
DevOps → Tech Lead (if infrastructure issue)
    ↓
Tech Lead → Project Manager (if timeline impact)
    ↓
Project Manager → Customer (if go-live impact)
```

**Max escalation time: 30 minutes**

---

## 📞 COMMUNICATION CHANNELS

| Channel | Purpose | Response Time |
|---------|---------|----------------|
| Slack #production-deployment | Team comms | Immediate |
| Daily 10am standup | Sync all hands | 15 min |
| Tech lead office hours | Ad-hoc help | 1 hour |
| Customer weekly call | Status updates | Weekly |

---

## 🎯 SUCCESS METRICS

By end of Week 5, you should have:

```
✅ 5 domains with HTTPS
✅ 5 APIs running
✅ 5 frontends deployed
✅ 5 databases online
✅ 17/17 isolation tests PASSING
✅ Monitoring & alerts configured
✅ Backups running & tested
✅ Zero security vulns
✅ Customer sign-off
✅ 4 companies live
✅ Zero downtime
✅ Zero data loss
```

---

## 🏁 FINAL CHECKLIST

**On Day 1:**
- [ ] Print this guide
- [ ] Print PRODUCTION_DEPLOYMENT_CHECKLIST.md
- [ ] Print PRODUCTION_TEST_RESULTS.md
- [ ] Assign each step to team member
- [ ] Schedule 10am daily standup
- [ ] Create Slack channel
- [ ] Kick off Week 1

---

**Let's ship this. Your team is ready. 🚀**

