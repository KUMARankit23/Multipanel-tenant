# Folder Structure & What to Build

This file maps out exactly what each folder should contain and what gets built when.

---

## Current Project Structure

```
loan-platform/
├── control-api/              ← Super Admin backend (NestJS/Express)
├── control-web/              ← Super Admin React portal (Vite)
├── company-api/              ← Company backend (Express, one per company)
├── company-web/              ← Company React portal (Vite)
└── infrastructure/           ← Deployment scripts & configs
```

---

## Phase 1 — Foundation (Week 1)

### What Gets Created

```
infrastructure/
├── db/
│   ├── control-schema.sql           ← Control DB tables
│   ├── company-schema.sql           ← Company DB tables (replicated per company)
│   └── seed-data.sql                ← Demo data for testing
│
├── nginx/
│   └── production.conf              ← Reverse proxy config (HTTPS, rate limiting)
│
├── ssl/
│   └── generate-certs.sh            ← Let's Encrypt automation script
│
├── tests/
│   ├── isolation.test.js            ← CT-01 to CT-17 isolation tests
│   └── integration.test.js          ← End-to-end tests
│
└── docs/
    ├── DEPLOYMENT_HTTPS.md          ← Full deployment guide
    └── PROVISIONING_MANUAL.md       ← How to manually provision a company
```

### Ownership

| Folder | Owner | Time |
|---|---|---|
| infrastructure/ssl/ | DevOps | 30 min |
| infrastructure/nginx/ | DevOps | 30 min |
| infrastructure/tests/isolation.test.js | QA | 4 hours |
| infrastructure/docs/ | Tech lead | 2 hours |

---

## Phase 2 — Manual Company 1 (Week 2)

### What Gets Created

```
infrastructure/
└── provision-company/
    ├── company-1/
    │   ├── create-database.sh       ← Setup co1_db
    │   ├── create-cPanel-account.sh ← Setup cPanel account
    │   ├── deploy-api.sh            ← Deploy Company 1 API
    │   └── deploy-web.sh            ← Deploy Company 1 web
    │
    └── manual-checklist.md          ← Step-by-step provisioning guide
```

### Ownership

| Task | Owner | Time |
|---|---|---|
| Database setup | DevOps | 1 hour |
| cPanel account | DevOps | 1 hour |
| API deployment | Backend | 2 hours |
| Web deployment | Frontend | 2 hours |
| Isolation testing | QA | 4 hours |

---

## Phase 3 — Provisioning Engine (Weeks 3–5)

### What Gets Created

New tables in `control-api` database:

```sql
-- control_db
CREATE TABLE provisioning_jobs (...)
CREATE TABLE provisioning_steps (...)
CREATE TABLE provisioning_logs (...)
```

New files in backend:

```
control-api/
├── src/
│   ├── routes/
│   │   └── provisioning.js          ← POST /provisioning-jobs, GET /provisioning-jobs/:id
│   │
│   ├── services/
│   │   ├── provisioning.service.js  ← Core provisioning logic
│   │   ├── cPanel.service.js        ← WHM API integration
│   │   ├── database.service.js      ← PostgreSQL setup
│   │   └── deployment.service.js    ← Deploy backend/frontend
│   │
│   ├── jobs/
│   │   ├── create-cPanel-account.js
│   │   ├── create-database.js
│   │   ├── grant-privileges.js
│   │   ├── generate-env.js
│   │   ├── run-migrations.js
│   │   ├── seed-data.js
│   │   ├── build-frontend.js
│   │   ├── deploy-to-cPanel.js
│   │   ├── health-check.js
│   │   └── rollback.js
│   │
│   └── middleware/
│       └── auth.js                  ← Require super_admin role
```

Frontend updates:

```
control-web/
└── src/
    └── pages/
        └── ProvisionCompany.jsx     ← Form + real-time progress tracking
```

### Ownership

| Component | Owner | Time |
|---|---|---|
| Database schema | Backend | 4 hours |
| Provisioning service (core logic) | Backend | 3 days |
| cPanel integration | Backend | 2 days |
| Database setup step | Backend | 1 day |
| Deployment steps | Backend + DevOps | 2 days |
| Rollback logic | Backend | 1 day |
| API endpoint | Backend | 1 day |
| Frontend UI | Frontend | 1 day |
| Testing & debugging | QA + Backend | 2 days |

**Total: 2–3 weeks for one backend engineer**

---

## Phase 4 — Monitoring (Week 6)

### What Gets Created

```
infrastructure/
├── monitoring/
│   ├── prometheus/
│   │   ├── prometheus.yml           ← Scrape targets
│   │   └── alerts.yml               ← Alert rules
│   │
│   ├── grafana/
│   │   ├── dashboards/
│   │   │   ├── control-api.json
│   │   │   ├── company-1-api.json
│   │   │   ├── company-2-api.json
│   │   │   ├── company-3-api.json
│   │   │   └── company-4-api.json
│   │   │
│   │   └── alerts/
│   │       └── slack-notifications.json
│   │
│   └── scripts/
│       └── setup-monitoring.sh      ← Docker-compose up
```

Backend updates:

```
all-apis/ (control-api, company-api)
├── src/
│   ├── middleware/
│   │   └── metrics.js               ← Prometheus client middleware
│   │
│   └── routes/
│       └── health.js                ← GET /health endpoint
```

### Ownership

| Component | Owner | Time |
|---|---|---|
| Prometheus setup | DevOps | 4 hours |
| Grafana dashboards | DevOps | 4 hours |
| Alert rules | DevOps | 4 hours |
| Health endpoints | Backend | 2 hours |
| Metrics middleware | Backend | 4 hours |

---

## Phase 5 — Backups & Resilience (Week 7–8)

### What Gets Created

```
infrastructure/
├── backup/
│   ├── backup-companies.sh          ← Nightly database backups
│   ├── backup-restore-test.sh       ← Verify restores work
│   ├── s3-sync.sh                   ← Upload to AWS S3 (or similar)
│   │
│   └── logs/
│       └── backup-20240115.log      ← Backup execution logs
```

Backend updates:

```
control-api/
└── src/
    ├── routes/
    │   └── backup.js                ← GET /backups, POST /restore/:backupId
    │
    └── services/
        └── backup.service.js        ← Backup & restore logic
```

### Ownership

| Component | Owner | Time |
|---|---|---|
| Backup scripts | DevOps | 2 days |
| S3 integration | DevOps | 1 day |
| Restore testing | DevOps | 1 day |
| Backup API endpoint | Backend | 1 day |

---

## Phase 6 — Security Hardening (Week 9)

### What Gets Created

```
infrastructure/
├── security/
│   ├── isolation-tests.js           ← CT-01 to CT-17 automated
│   ├── dast-scan.sh                 ← OWASP ZAP automation
│   ├── tls-check.sh                 ← SSL Labs API check
│   └── secrets-scan.sh              ← No secrets in git history
```

### Ownership

| Component | Owner | Time |
|---|---|---|
| Isolation test automation | QA | 1 day |
| DAST scan automation | Security | 1 day |
| TLS verification | DevOps | 4 hours |
| Secrets scan | DevOps | 2 hours |

---

## Phase 7 — Go-Live (Week 10)

### What Gets Created

```
infrastructure/
├── runbooks/
│   ├── CUTOVER_PLAN.md              ← Step-by-step go-live procedure
│   ├── INCIDENT_RESPONSE.md         ← How to respond to outages
│   ├── ROLLBACK.md                  ← How to rollback a bad deploy
│   │
│   └── health-check-procedures/
│       ├── manual-health-check.sh   ← Run all health endpoints
│       └── verify-isolation.sh      ← Run CT-01 to CT-17 in production
```

### Ownership

| Component | Owner | Time |
|---|---|---|
| Runbooks | Tech lead | 2 days |
| Go-live procedure | DevOps | 1 day |
| Incident response | Tech lead | 1 day |

---

## Complete File Tree (End State)

```
loan-platform/
│
├── README.md                        ← Project overview
├── IMPLEMENTATION_ROADMAP.md        ← Your current guide
├── WEEK1_CHECKLIST.md               ← Week 1 daily tasks
├── FOLDER_STRUCTURE.md              ← This file
│
├── control-api/
│   ├── package.json
│   ├── .env.example
│   ├── src/
│   │   ├── index.js
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── companies.js
│   │   │   ├── provisioning.js      ← NEW
│   │   │   ├── health.js            ← NEW
│   │   │   └── ...
│   │   ├── services/
│   │   │   ├── provisioning.service.js      ← NEW
│   │   │   ├── cPanel.service.js            ← NEW
│   │   │   ├── database.service.js          ← NEW
│   │   │   └── ...
│   │   ├── jobs/
│   │   │   ├── create-cPanel-account.js     ← NEW
│   │   │   ├── create-database.js           ← NEW
│   │   │   └── ...
│   │   └── middleware/
│   │       ├── metrics.js           ← NEW (monitoring)
│   │       └── ...
│   │
│   └── db/
│       └── migrations/
│           └── 001-provisioning-tables.sql  ← NEW
│
├── control-web/
│   ├── package.json
│   ├── tailwind.config.js
│   ├── src/
│   │   ├── pages/
│   │   │   └── ProvisionCompany.jsx         ← NEW
│   │   └── ...
│
├── company-api/
│   ├── package.json
│   ├── .env.example
│   ├── .env.company1
│   ├── .env.company2
│   ├── .env.company3
│   ├── .env.company4
│   ├── src/
│   │   ├── index.js
│   │   ├── routes/
│   │   │   ├── health.js            ← NEW
│   │   │   └── ...
│   │   └── middleware/
│   │       ├── metrics.js           ← NEW (monitoring)
│   │       └── ...
│   └── db/
│       └── migrations/
│
├── company-web/
│   ├── package.json
│   ├── tailwind.config.js
│   ├── .env.example
│   ├── src/
│   │   └── ...
│
└── infrastructure/
    │
    ├── db/
    │   ├── control-schema.sql
    │   ├── company-schema.sql
    │   └── seed-data.sql
    │
    ├── nginx/
    │   └── production.conf
    │
    ├── ssl/
    │   └── generate-certs.sh
    │
    ├── provision-company/
    │   ├── company-1/
    │   │   ├── create-database.sh
    │   │   ├── create-cPanel-account.sh
    │   │   ├── deploy-api.sh
    │   │   └── deploy-web.sh
    │   └── manual-checklist.md
    │
    ├── monitoring/
    │   ├── prometheus/
    │   │   ├── prometheus.yml
    │   │   └── alerts.yml
    │   ├── grafana/
    │   │   ├── dashboards/
    │   │   │   ├── control-api.json
    │   │   │   ├── company-1-api.json
    │   │   │   ├── company-2-api.json
    │   │   │   ├── company-3-api.json
    │   │   │   └── company-4-api.json
    │   │   └── alerts/
    │   │       └── slack-notifications.json
    │   └── scripts/
    │       └── setup-monitoring.sh
    │
    ├── backup/
    │   ├── backup-companies.sh
    │   ├── backup-restore-test.sh
    │   ├── s3-sync.sh
    │   └── logs/
    │
    ├── security/
    │   ├── isolation-tests.js
    │   ├── dast-scan.sh
    │   ├── tls-check.sh
    │   └── secrets-scan.sh
    │
    ├── runbooks/
    │   ├── CUTOVER_PLAN.md
    │   ├── INCIDENT_RESPONSE.md
    │   ├── ROLLBACK.md
    │   └── health-check-procedures/
    │       ├── manual-health-check.sh
    │       └── verify-isolation.sh
    │
    ├── tests/
    │   ├── isolation.test.js
    │   └── integration.test.js
    │
    ├── docs/
    │   ├── DEPLOYMENT_HTTPS.md
    │   ├── PROVISIONING_MANUAL.md
    │   └── ARCHITECTURE.md
    │
    └── docker-compose.yml           ← Local dev setup
```

---

## What Each Team Builds

### Backend Engineer

**Week 1:** Nothing (foundation work by DevOps)

**Weeks 2–3:** Company 1 manual provisioning
- ✓ Set up database migrations
- ✓ Seed demo data
- ✓ Test API endpoints

**Weeks 3–5:** Provisioning engine
- Create provisioning_jobs & provisioning_steps tables
- Build provisioning.service.js (core engine)
- Build 10 step job files (create-cPanel-account.js, etc.)
- Build API endpoint: POST /provisioning-jobs
- Build API endpoint: GET /provisioning-jobs/:id
- Implement rollback logic
- Add health endpoint

**Week 6:** Monitoring
- Add metrics middleware
- Add GET /health endpoint
- Return database & system health

**Week 7:** Backups
- Implement backup API endpoints
- Restore functionality

---

### Frontend Engineer

**Week 1:** Nothing (foundation work by DevOps)

**Week 2:** Company 1 manual provisioning
- Test login with demo data
- Verify dashboard works

**Weeks 3–5:** Update control-web
- Create ProvisionCompany.jsx page
- Form to enter company details
- Real-time progress tracking (polling)
- Status display for each step
- Error message handling

**Week 6:** Monitoring dashboard
- Add monitoring page to control-web
- Display metrics for each company
- Show health status

**Week 9:** Security verification
- Add "Run Isolation Tests" button
- Display test results

---

### DevOps Engineer

**Week 1:** Foundation (all core tasks)
- [ ] Verify hosting infrastructure
- [ ] Deploy SSL/HTTPS
- [ ] Database isolation testing
- [ ] Nginx reverse proxy setup

**Week 2:** Company 1 deployment
- [ ] Create database
- [ ] Create cPanel account
- [ ] Deploy API and web

**Weeks 3–5:** (Supporting role)
- [ ] Create scripts for provisioning steps
- [ ] Test automation

**Week 6:** Monitoring setup
- [ ] Deploy Prometheus + Grafana
- [ ] Configure scrape targets
- [ ] Create dashboards
- [ ] Set up alerts

**Week 7–8:** Backups
- [ ] Create backup scripts
- [ ] Set up S3 sync
- [ ] Test restore procedure

**Week 9:** Security
- [ ] Run DAST scan
- [ ] Verify TLS configuration
- [ ] Scan for secrets in git

**Week 10:** Go-live
- [ ] Run cutover procedure
- [ ] Monitor health
- [ ] Handle any issues

---

### QA Engineer

**Week 1:** Nothing (foundation work by DevOps)

**Week 2:** Isolation testing
- Run CT-01 to CT-17 manual tests
- Document results
- Verify database isolation

**Weeks 3–5:** Provisioning automation testing
- Test Company 2 provisioning
- Test Company 3 provisioning
- Test failure scenarios (step 5 fails, etc.)
- Test rollback

**Week 6:** Monitoring verification
- Verify health checks work
- Verify alerts fire
- Test alert resolution

**Week 9:** Security testing
- Verify isolation tests still pass
- Run DAST scan
- Document results

**Week 10:** UAT
- Customer acceptance testing
- Sign-off

---

### Project Manager

**Week 1:** Lock 5 decisions
- Get client sign-off
- Document decisions

**Throughout:** Status tracking
- Weekly standup notes
- Risk management
- Communication with client

**Week 10:** Go-live coordination
- Communicate to customers
- Handle issues
- Celebrate launch!

---

## Daily Check-In Template

```
DATE: __________
TIME: 10:00 AM

🚀 WHAT GOT DONE YESTERDAY?
Backend:  ___________________________________________
Frontend: ___________________________________________
DevOps:   ___________________________________________
QA:       ___________________________________________

🎯 WHAT'S BEING DONE TODAY?
Backend:  ___________________________________________
Frontend: ___________________________________________
DevOps:   ___________________________________________
QA:       ___________________________________________

🚧 ANY BLOCKERS?
[ ] Yes — describe below
[ ] No

Blocker details:
___________________________________________

🔒 ISOLATION STATUS?
[ ] All tests passing
[ ] Need to investigate
[ ] Broken — need immediate fix

Comments:
___________________________________________

✅ PHASE PROGRESS?
Phase 1: ___% (Goal: 100% by Friday)
Phase 2: ___% (Goal: 100% by next Friday)
Phase 3: ___% (Goal: 100% in 3 weeks)
```

---

## How to Use This Document

1. **Print this file** and put it on your team's shared wall
2. **Each engineer** knows exactly what folder they need to create/modify
3. **Each week** you know what new files get created
4. **All isolation happens in designated folders** (infrastructure/tests/)
5. **When someone asks "where does X go?"** you can point to this document

---

## Questions to Answer

**"Where do I put the provisioning job steps?"**
→ `control-api/src/jobs/` (one file per step)

**"Where do I put the provisioning API route?"**
→ `control-api/src/routes/provisioning.js`

**"Where do I put the monitoring dashboard?"**
→ `infrastructure/monitoring/grafana/dashboards/`

**"Where do I put the backup automation scripts?"**
→ `infrastructure/backup/`

**"Where do I put the isolation tests?"**
→ `infrastructure/tests/isolation.test.js`

**"Where do I document the go-live procedure?"**
→ `infrastructure/runbooks/CUTOVER_PLAN.md`

---

