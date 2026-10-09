# Production Implementation Roadmap

## Phase 1: Foundation Setup (Week 1)

### Step 1.1: Verify Hosting Infrastructure
**Time: 2–3 hours | Owner: DevOps**

- [ ] SSH to production server
- [ ] Verify cPanel/WHM installed and accessible
- [ ] Test WHM API connectivity
- [ ] Confirm createacct command works
- [ ] Verify PostgreSQL installed and running
- [ ] Check ports 80, 443, 22 are open
- [ ] Verify free disk space (min 100GB)
- [ ] Set up SSH key-only access

**Blocker:** If any of these fail, STOP and fix before proceeding.

---

### Step 1.2: Lock Five Critical Decisions
**Time: 1–2 hours | Owner: Project Manager + Tech Lead**

Get written sign-off on:
- [ ] **D-1:** VPS/dedicated with cPanel/WHM access
- [ ] **D-2:** Database-per-company model (separate PostgreSQL DB per company)
- [ ] **D-11:** cPanel tier (Pro tier for 5+ companies)
- [ ] **D-3:** Company staff get cPanel access (Y/N)
- [ ] **D-13:** Store WHM passwords or one-time sessions only

**If any decision changes, update the architecture and notify team immediately.**

---

### Step 1.3: Set Up SSL/HTTPS
**Time: 30 minutes | Owner: DevOps**

```bash
# 1. Provision Let's Encrypt certificates
chmod +x infrastructure/ssl/generate-certs.sh
./infrastructure/ssl/generate-certs.sh

# 2. Deploy Nginx reverse proxy
sudo cp infrastructure/nginx/production.conf /etc/nginx/sites-available/loan-platform
sudo ln -s /etc/nginx/sites-available/loan-platform /etc/nginx/sites-enabled/
sudo sed -i 's/yourdomain.com/YOUR_ACTUAL_DOMAIN/g' /etc/nginx/sites-enabled/loan-platform

# 3. Test and start
sudo nginx -t
sudo systemctl restart nginx

# 4. Verify all five domains respond with HTTPS
curl https://admin.yourdomain.com
curl https://company1.yourdomain.com
```

- [ ] All five domains respond with HTTPS
- [ ] SSL certificate is valid (check with ssllabs.com)
- [ ] Auto-renewal is set up and tested

---

### Step 1.4: Database Isolation Test
**Time: 1 hour | Owner: DevOps**

```bash
# 1. Create test databases
sudo -u postgres psql <<EOF
CREATE DATABASE test_co1_db;
CREATE DATABASE test_co2_db;
CREATE USER test_co1_user PASSWORD 'password123';
CREATE USER test_co2_user PASSWORD 'password456';
GRANT ALL PRIVILEGES ON DATABASE test_co1_db TO test_co1_user;
GRANT ALL PRIVILEGES ON DATABASE test_co2_db TO test_co2_user;
EOF

# 2. Verify isolation
psql -U test_co1_user -d test_co1_db -c "SELECT 1;"  # Should work
psql -U test_co1_user -d test_co2_db -c "SELECT 1;"  # Should FAIL

# 3. Verify database-level isolation
psql -U postgres -d test_co1_db <<EOF
CREATE TABLE co1_data (id INT, name TEXT);
INSERT INTO co1_data VALUES (1, 'Company 1 Secret');
EOF

psql -U test_co1_user -d test_co1_db -c "SELECT * FROM co1_data;"  # Should work
psql -U test_co2_user -d test_co1_db -c "SELECT * FROM co1_data;"  # Should FAIL (permission denied)
```

- [ ] test_co1_user can access test_co1_db
- [ ] test_co1_user CANNOT access test_co2_db
- [ ] Database boundary verified and working

---

## Phase 2: Manual Proof of Concept (Week 2)

### Step 2.1: Provision Company 1 Manually
**Time: 3–4 hours | Owner: Full-stack engineer**

**Goal:** Create Company 1 database and backend/frontend from scratch to prove the manual process works.

```bash
# 1. Create cPanel account for Company 1
# (Use WHM API or manual cPanel)
# Account name: company1
# Domain: company1.yourdomain.com

# 2. Create Company 1 database
sudo -u postgres psql <<EOF
CREATE DATABASE co1_db;
CREATE USER co1_user PASSWORD 'secure_password_here';
GRANT ALL PRIVILEGES ON DATABASE co1_db TO co1_user;
EOF

# 3. Create .env file for Company 1
cp company-api/.env.example company-api/.env.company1
# Edit with:
# PORT=5001
# COMPANY_ID=company_1
# COMPANY_NAME=Company One
# DATABASE_URL=postgres://co1_user:password@localhost:5432/co1_db
# JWT_SECRET=<generate random 64-char secret>
# CONTROL_API_URL=https://admin.yourdomain.com

# 4. Run database migrations
cd company-api
npm install
node -r dotenv/config src/db/migrate.js dotenv_config_path=.env.company1

# 5. Seed demo data
node -r dotenv/config src/db/seed-demo.js dotenv_config_path=.env.company1

# 6. Start Company 1 API
npm run dev:co1  # Runs on port 5001

# 7. Build and deploy Company 1 web
cd ../company-web
npm install
VITE_API_URL=https://company1.yourdomain.com \
VITE_COMPANY_NAME="Company One" \
npm run build
# Copy dist/* to /var/www/company1-web/

# 8. Test login
# Go to https://company1.yourdomain.com
# Login as: customer1@company1.com / Password@123
# Verify: you can see the dashboard
```

Checklist:
- [ ] Company 1 database created and isolated
- [ ] Company 1 API running on port 5001
- [ ] Company 1 web accessible at https://company1.yourdomain.com
- [ ] Staff login works (staff@company1.com)
- [ ] Customer login works (customer1@company1.com)
- [ ] Dashboard displays without errors
- [ ] Can create a new loan application

---

### Step 2.2: Run Isolation Test Suite (CT-01 to CT-17)
**Time: 2–3 hours | Owner: QA + Security engineer**

**Goal:** Prove Company 1 cannot access Company 2 data (even before Company 2 exists).

```bash
# Run the test suite
npm run test:isolation

# Manual tests if automated tests don't exist yet:

# CT-01: Company 1 token works at Company 1 API
curl -X GET https://company1.yourdomain.com/api/auth/me \
  -H "Authorization: Bearer <COMPANY_1_JWT_TOKEN>"
# Expected: 200 OK, user details

# CT-02: Company 1 token is rejected at non-existent Company 2 API
curl -X GET https://company2.yourdomain.com/api/auth/me \
  -H "Authorization: Bearer <COMPANY_1_JWT_TOKEN>"
# Expected: 401 Unauthorized or connection refused

# CT-03: Company 1 user cannot guess Company 2 app IDs
curl -X GET https://company1.yourdomain.com/api/applications/2 \
  -H "Authorization: Bearer <COMPANY_1_CUSTOMER_TOKEN>"
# Expected: 404 Not Found (not 200 OK)

# CT-04: Company 1 database user cannot read Company 2 database
psql -U co1_user -d co1_db -c "SELECT * FROM applications LIMIT 1;"  # Works
# (Cannot query co2_db at all — permission denied at database level)

# CT-05 to CT-17: Additional isolation scenarios
# [See full test suite in infrastructure/tests/isolation.test.js]
```

**GATE:** If any test fails → **STOP** and fix the isolation layer before proceeding.

- [ ] All CT-01 to CT-17 tests pass
- [ ] No cross-company data leakage
- [ ] Database-level isolation confirmed
- [ ] API-level isolation confirmed
- [ ] Token validation confirmed

---

## Phase 3: Build Provisioning Engine (Weeks 3–5)

### Step 3.1: Design Provisioning Jobs Table
**Time: 2 hours | Owner: Backend engineer**

Create a table in control_db to track provisioning jobs:

```sql
CREATE TABLE provisioning_jobs (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  company_name VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',  -- pending, in_progress, completed, failed, rolled_back
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP,
  current_step INT DEFAULT 0,
  total_steps INT DEFAULT 10,
  error_message TEXT,
  FOREIGN KEY (company_id) REFERENCES companies(id)
);

CREATE TABLE provisioning_steps (
  id UUID PRIMARY KEY,
  job_id UUID NOT NULL,
  step_number INT,
  step_name VARCHAR(255),  -- e.g., "Create cPanel account"
  status VARCHAR(50),      -- pending, running, completed, failed
  output TEXT,             -- stdout from step execution
  error TEXT,              -- stderr if failed
  duration_ms INT,         -- milliseconds to execute
  created_at TIMESTAMP DEFAULT NOW(),
  FOREIGN KEY (job_id) REFERENCES provisioning_jobs(id)
);
```

- [ ] Tables created in control_db
- [ ] Indexes on job_id, company_id for fast lookups
- [ ] Migrations written and tested

---

### Step 3.2: Implement 10-Step Provisioning Engine
**Time: 5–7 days | Owner: Backend engineer**

Create a service that executes these 10 steps idempotently:

```javascript
// provisioning/provisioning.service.js

const STEPS = [
  { num: 1,  name: 'Create cPanel account', fn: createCPanelAccount },
  { num: 2,  name: 'Create database', fn: createDatabase },
  { num: 3,  name: 'Create database user', fn: createDatabaseUser },
  { num: 4,  name: 'Grant database privileges', fn: grantPrivileges },
  { num: 5,  name: 'Generate environment file', fn: generateEnv },
  { num: 6,  name: 'Run database migrations', fn: runMigrations },
  { num: 7,  name: 'Seed demo data', fn: seedDemoData },
  { num: 8,  name: 'Build React frontend', fn: buildFrontend },
  { num: 9,  name: 'Deploy to cPanel', fn: deployCPanel },
  { num: 10, name: 'Health check', fn: healthCheck },
];

async function executeJob(jobId) {
  const job = await Job.findById(jobId);
  
  for (const step of STEPS) {
    // Check if already completed
    const existingStep = await Step.findOne({ job_id: jobId, step_number: step.num });
    if (existingStep?.status === 'completed') {
      continue;  // Already done, skip
    }
    
    try {
      const result = await step.fn(job);
      await Step.create({
        job_id: jobId,
        step_number: step.num,
        step_name: step.name,
        status: 'completed',
        output: JSON.stringify(result),
      });
    } catch (err) {
      await Step.create({
        job_id: jobId,
        step_number: step.num,
        step_name: step.name,
        status: 'failed',
        error: err.message,
      });
      
      // Rollback previous steps
      await rollbackJob(jobId);
      throw err;
    }
  }
}

async function rollbackJob(jobId) {
  // Reverse completed steps in reverse order
  const steps = await Step.find({ job_id: jobId });
  for (const step of steps.reverse()) {
    if (step.status === 'completed') {
      await step.rollback();
    }
  }
}
```

**Key requirements:**
- [ ] Idempotent: can be safely re-run without duplicating resources
- [ ] Resumable: if step 5 fails, can retry from step 5 (not step 1)
- [ ] Rollback-capable: if step 8 fails, rolls back steps 1–7 cleanly
- [ ] Async: does not block the Super Admin portal
- [ ] Logged: every step logs its output, timing, and errors

---

### Step 3.3: Create Provisioning API Endpoint
**Time: 1–2 days | Owner: Backend engineer**

Add endpoint to Control API:

```javascript
// control-api/routes/provisioning.js

router.post('/provisioning-jobs', authMiddleware, async (req, res) => {
  const { company_name, domain, admin_email } = req.body;
  
  // Validate
  if (!company_name || !domain) return res.status(400).json({ error: 'Missing fields' });
  
  // Create company record
  const company = await Company.create({
    name: company_name,
    domain,
    admin_email,
    status: 'provisioning',
  });
  
  // Create provisioning job
  const job = await ProvisioningJob.create({
    company_id: company.id,
    company_name,
    status: 'pending',
  });
  
  // Start job in background
  executeProvisioningJob(job.id).catch(err => {
    console.error(`Job ${job.id} failed:`, err);
  });
  
  res.json({ job_id: job.id, company_id: company.id });
});

router.get('/provisioning-jobs/:jobId', authMiddleware, async (req, res) => {
  const job = await ProvisioningJob.findById(req.params.jobId);
  const steps = await ProvisioningStep.find({ job_id: job.id });
  
  res.json({
    job,
    steps: steps.map(s => ({
      step: s.step_number,
      name: s.step_name,
      status: s.status,
      error: s.error,
      duration_ms: s.duration_ms,
    })),
  });
});
```

- [ ] POST /provisioning-jobs creates a new job
- [ ] GET /provisioning-jobs/:id shows real-time progress
- [ ] Jobs run async and don't block the portal
- [ ] Super Admin can see progress in real-time

---

### Step 3.4: Update Super Admin Portal UI
**Time: 1–2 days | Owner: Frontend engineer**

Add provisioning view to control-web:

```jsx
// control-web/src/pages/ProvisionCompany.jsx

import { useState } from 'react';
import api from '../api';

export default function ProvisionCompany() {
  const [formData, setFormData] = useState({ company_name: '', domain: '', admin_email: '' });
  const [job, setJob] = useState(null);
  const [polling, setPolling] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const res = await api.post('/api/provisioning-jobs', formData);
    setJob(res.data);
    setPolling(true);
  }

  // Poll every 2 seconds
  useEffect(() => {
    if (!polling || !job) return;
    const interval = setInterval(async () => {
      const res = await api.get(`/api/provisioning-jobs/${job.job_id}`);
      setJob(res.data);
      if (res.data.job.status === 'completed' || res.data.job.status === 'failed') {
        setPolling(false);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [polling, job]);

  if (job && polling) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold mb-4">Provisioning: {job.job.company_name}</h1>
        <div className="space-y-2">
          {job.steps.map(s => (
            <div key={s.step} className="flex items-center gap-3 p-3 bg-slate-100 rounded">
              <span className="text-sm font-semibold text-slate-700 w-2 h-2 rounded-full" 
                style={{ backgroundColor: s.status === 'completed' ? 'green' : s.status === 'failed' ? 'red' : 'gray' }}/>
              <span className="text-sm">{s.name}</span>
              {s.duration_ms && <span className="text-xs text-slate-500 ml-auto">{s.duration_ms}ms</span>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto p-8">
      <input type="text" placeholder="Company Name" value={formData.company_name}
        onChange={e => setFormData({...formData, company_name: e.target.value})} required />
      <input type="text" placeholder="Domain (company1.yourdomain.com)" value={formData.domain}
        onChange={e => setFormData({...formData, domain: e.target.value})} required />
      <input type="email" placeholder="Admin Email" value={formData.admin_email}
        onChange={e => setFormData({...formData, admin_email: e.target.value})} required />
      <button type="submit" className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded">
        Start Provisioning
      </button>
    </form>
  );
}
```

- [ ] Form to enter company details
- [ ] Real-time progress bar showing step-by-step status
- [ ] Error messages if any step fails
- [ ] Success message and company details on completion

---

### Step 3.5: Test Automated Provisioning
**Time: 2–3 days | Owner: QA**

Test scenarios:

```bash
# Test 1: Provision Company 2 fully automated
POST /provisioning-jobs
{
  "company_name": "Company Two",
  "domain": "company2.yourdomain.com",
  "admin_email": "admin@company2.com"
}
# Expected: Job completes all 10 steps successfully
# Verify: https://company2.yourdomain.com loads and works

# Test 2: Provision Company 3 while Company 2 is under load
# (run load tests on Company 2 while provisioning Company 3)
# Expected: Company 2 performance unaffected, Company 3 provisions successfully

# Test 3: Simulate step 8 failure (deploy fails)
# Expected: Job rolls back steps 1–7 cleanly, database cleaned up

# Test 4: Resume failed job (hit retry)
# Expected: Job continues from step 8, does not re-run steps 1–7

# Test 5: Provision Company 5 after 1–4 are live
# Expected: All four companies continue running, Company 5 becomes available

# Test 6: Isolation still holds after provisioning Company 5
# Expected: CT-01 to CT-17 tests still pass
```

- [ ] Companies 2 & 3 provision successfully
- [ ] No impact to Companies 1 during provisioning
- [ ] Isolation tests pass after provisioning
- [ ] Rollback cleans up properly on failure
- [ ] Resume works correctly

---

## Phase 4: Monitoring & Resilience (Weeks 6–8)

### Step 4.1: Deploy Monitoring Stack
**Time: 2–3 days | Owner: DevOps**

Choose one:
- Prometheus + Grafana (self-hosted, free)
- Datadog, New Relic, or Scout (managed, paid)

```bash
# Example: Prometheus + Grafana
docker-compose up -d prometheus grafana

# Configure scrape targets (prometheus.yml)
global:
  scrape_interval: 60s

scrape_configs:
  - job_name: control_api
    static_configs:
      - targets: ['localhost:4000']
  - job_name: company_1_api
    static_configs:
      - targets: ['localhost:5001']
  - job_name: company_2_api
    static_configs:
      - targets: ['localhost:5002']
  # ... repeat for companies 3, 4, 5
```

- [ ] Prometheus scraping all APIs
- [ ] Grafana dashboards created for each company
- [ ] CPU, memory, request rate metrics visible
- [ ] Database connection pool metrics tracked

---

### Step 4.2: Implement Health Endpoints
**Time: 1 day | Owner: Backend**

Each API needs:

```javascript
// All APIs: GET /health

router.get('/health', (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date(),
    version: '1.0.0',
    database: await checkDatabase(),
    uptime: process.uptime(),
  };
  
  if (health.database.status !== 'ok') {
    health.status = 'degraded';
  }
  
  res.status(health.status === 'ok' ? 200 : 503).json(health);
});

// Control API: GET /companies/:id/health
router.get('/companies/:id/health', async (req, res) => {
  const company = await Company.findById(req.params.id);
  
  try {
    const companyHealth = await axios.get(`https://company${company.id}.yourdomain.com/health`);
    res.json({
      company_id: company.id,
      status: companyHealth.data.status,
      last_check: new Date(),
    });
  } catch (err) {
    res.json({
      company_id: company.id,
      status: 'down',
      error: err.message,
    });
  }
});
```

- [ ] Health endpoint on all APIs
- [ ] Checks database connectivity
- [ ] Control API can poll all company health
- [ ] Health data stored for trending

---

### Step 4.3: Set Up Alerting
**Time: 1–2 days | Owner: DevOps**

Alerts to trigger:
- Company API is down (2 consecutive failures)
- Error rate > 5% per company
- p95 latency > 3 seconds
- Disk usage > 80%
- Database backup missed

```bash
# Example: AlertManager rules (Prometheus)
groups:
  - name: company_platform
    rules:
      - alert: CompanyAPIDown
        expr: up{job=~"company_[0-9]_api"} == 0
        for: 2m
        annotations:
          summary: "Company {{ $labels.job }} is down"
          
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.05
        for: 5m
        annotations:
          summary: "High error rate on {{ $labels.instance }}"
```

Send alerts to Slack:

```bash
# /notify-ops channel
🚨 Company 1 API down (2 min)
- Last check: 5 mins ago
- Error: Connection refused
- Action: Check database connection, restart API
```

- [ ] Alerts firing to ops Slack channel
- [ ] On-call engineer notified within 5 minutes of outage
- [ ] Alert includes enough context to start investigating

---

### Step 4.4: Implement Backups
**Time: 2–3 days | Owner: DevOps**

Automated backup script:

```bash
#!/bin/bash
# /usr/local/bin/backup-companies.sh

for company_id in 1 2 3 4 5; do
  db_name="co${company_id}_db"
  backup_file="/backup/${db_name}-$(date +%Y%m%d-%H%M%S).sql.gz"
  
  # Dump database
  pg_dump -U co${company_id}_user $db_name | gzip > $backup_file
  
  # Upload to off-site location (AWS S3, Google Cloud, etc.)
  aws s3 cp $backup_file s3://backups-loan-platform/
  
  # Keep local backups for 7 days
  find /backup -name "${db_name}-*.sql.gz" -mtime +7 -delete
done
```

Schedule nightly:

```bash
# Add to crontab
0 2 * * * /usr/local/bin/backup-companies.sh
0 4 * * * /usr/local/bin/backup-companies.sh
0 6 * * * /usr/local/bin/backup-companies.sh
```

Test restore:

```bash
# Test restoring Company 1 from yesterday's backup
gunzip < /backup/co1_db-20240107-020000.sql.gz | \
  psql -U postgres -d co1_db_restore

# Verify data
psql -U co1_user -d co1_db_restore -c "SELECT COUNT(*) FROM applications;"
```

- [ ] Backups run on schedule
- [ ] All 5 companies backed up
- [ ] Backup can be restored successfully
- [ ] Restore test document(ed (RPO/RTO targets met)

---

## Phase 5: Security Hardening (Week 9)

### Step 5.1: Run Isolation Test Suite
**Time: 4 hours | Owner: QA + Security**

Run automated tests:

```bash
npm run test:isolation

# Expected output:
# CT-01: PASS
# CT-02: PASS
# ...
# CT-17: PASS
# All 17 tests passing
```

- [ ] All CT-01 to CT-17 tests passing
- [ ] No cross-company access possible
- [ ] Database isolation verified
- [ ] API isolation verified
- [ ] Token validation verified

---

### Step 5.2: Run Security Scans
**Time: 1 day | Owner: Security**

```bash
# DAST scan (OWASP ZAP)
zaproxy -cmd -quickurl https://admin.yourdomain.com -quickout report.html

# TLS configuration check
curl https://www.ssllabs.com/api/v3/analyze?host=admin.yourdomain.com

# Dependency scan
npm audit

# Secrets scan (ensure no .env committed)
git log --all --full-history -S "JWT_SECRET" -- *.js *.json
```

- [ ] No critical vulnerabilities found
- [ ] TLS configuration is A+ grade
- [ ] No secrets in git history
- [ ] npm audit shows 0 high-severity issues

---

## Phase 6: Go-Live (Week 10)

### Step 6.1: UAT with Client
**Time: 2–3 days | Owner: QA + Client**

Test scenarios:
- [ ] Super Admin can provision a company
- [ ] Customer can apply for a loan at Company 1
- [ ] Company 2 staff cannot see Company 1 application
- [ ] Company 1 staff can approve/reject applications
- [ ] Audit logs all actions
- [ ] Emails send on approval/rejection
- [ ] Documents upload and display correctly
- [ ] Reports generate without errors
- [ ] Client signs off on all tests

---

### Step 6.2: Cutover (Migration Day)
**Time: 4–6 hours + 24/7 support for 1 week | Owner: DevOps**

**Timeline:**

| Time | Action | Owner |
|---|---|---|
| 8:00 AM | Deploy Control API to production | DevOps |
| 8:30 AM | Verify Control API health | DevOps |
| 9:00 AM | Deploy Company 1 (canary) | DevOps |
| 9:30 AM | Verify Company 1 isolation tests | QA |
| 10:00 AM | Deploy Company 2 | DevOps |
| 10:30 AM | Deploy Company 3 | DevOps |
| 11:00 AM | Deploy Company 4 | DevOps |
| 11:30 AM | Final verification (all companies running, no cross-company access) | QA |
| 12:00 PM | Go-live (announce to customers) | PM |
| 24/7 | On-call support for next week | DevOps + backend |

**Rollback plan:** If any step fails, revert to previous version and investigate offline.

- [ ] All four companies live and healthy
- [ ] Isolation tests pass
- [ ] No customer data loss
- [ ] Health endpoints all responding 200 OK
- [ ] 24/7 on-call team in place

---

## Critical Checks

Before deploying each phase, verify:

| Check | How | Status |
|---|---|---|
| Database isolation works | CT-01 to CT-17 pass | [ ] |
| SSL certificates valid | ssllabs.com gives A+ | [ ] |
| Health endpoints responding | curl /health returns 200 | [ ] |
| Backups automated and tested | Restore test passes | [ ] |
| Monitoring live | Grafana shows all metrics | [ ] |
| Alerts configured | Test alert fires to Slack | [ ] |
| No secrets in code | git scan shows 0 secrets | [ ] |
| Rate limiting works | Hit /api/auth/login 10x, get 429 | [ ] |
| CORS configured | Only prod domains allowed | [ ] |
| Load balancer (if used) configured | Sticky sessions, health checks | [ ] |

---

## Team Assignments

| Role | Weeks 1–2 | Weeks 3–5 | Week 6 | Weeks 7–8 | Week 9 | Week 10 |
|---|---|---|---|---|---|---|
| Backend | — | Provisioning engine | — | — | — | On-call |
| Frontend | — | — | — | — | — | Handover |
| DevOps | Hosting, SSL | — | — | Monitoring, backups | Hardening | Cutover |
| QA | Isolation tests | — | — | — | Security scans | UAT, Go-live |
| PM | Lock decisions | — | — | — | — | Coordination |

---

## Success Criteria

By end of Week 10:
- [ ] All four companies provisioned and live
- [ ] Zero cross-company data leaks (all isolation tests pass)
- [ ] HTTPS deployed with valid certificates
- [ ] Monitoring live and alerting configured
- [ ] Automated backups working and tested
- [ ] Security audit passed
- [ ] Provisioning engine automated (can provision Company 5 from portal)
- [ ] Runbooks handed over to ops team
- [ ] 24/7 on-call team in place
- [ ] Client signed off on UAT

**GO-LIVE APPROVED** ✅

