# Quick Start Reference (Keep This Handy!)

## Your Role?

### 🔧 DevOps Engineer
**This Week:** Infrastructure & SSL
```bash
# Verify hosting
ssh user@server
sudo systemctl status postgresql
ufw status

# Deploy SSL
./infrastructure/ssl/generate-certs.sh
sudo cp infrastructure/nginx/production.conf /etc/nginx/sites-available/loan-platform
sudo systemctl restart nginx

# Test database isolation
psql -U test_co1_user -d test_co1_db -c "SELECT 1;"
psql -U test_co1_user -d test_co2_db -c "SELECT 1;"  # Should FAIL
```

**Next Week:** Company 1 database
```bash
sudo -u postgres psql <<EOF
CREATE DATABASE co1_db;
CREATE USER co1_user PASSWORD 'password';
GRANT ALL PRIVILEGES ON DATABASE co1_db TO co1_user;
EOF
```

---

### 💻 Backend Engineer
**This Week:** Nothing (wait for DevOps)

**Next Week:** Company 1 API
```bash
cd company-api
cp .env.example .env.company1
# Edit: PORT=5001, DATABASE_URL, JWT_SECRET, COMPANY_ID=company_1
npm run dev:co1
```

**Then:** Provisioning engine (3 weeks)
- [ ] Create provisioning tables
- [ ] Build provisioning.service.js
- [ ] Build 10 job steps
- [ ] Build API endpoint

---

### 🎨 Frontend Engineer
**This Week:** Nothing (wait for DevOps)

**Next Week:** Test Company 1 web
```bash
cd company-web
npm install
VITE_API_URL=http://localhost:5001 \
VITE_COMPANY_NAME="Company One" \
npm run dev
# Login: customer1@company1.com / Password@123
```

**Then:** Build ProvisionCompany.jsx (1 week)
- Form for entering company details
- Real-time progress tracking
- Status display for each step

---

### 🧪 QA Engineer
**This Week:** Write isolation tests
```bash
# Test database isolation (manual)
psql -U test_co1_user -d test_co1_db -c "SELECT 1;"  # OK
psql -U test_co1_user -d test_co2_db -c "SELECT 1;"  # FAIL (expected)

# Create automated tests (file: infrastructure/tests/isolation.test.js)
# Test CT-01 to CT-17 (see IMPLEMENTATION_ROADMAP.md)

# Run tests
npm run test:isolation
```

**Next Week:** Run against Company 1
```bash
# All tests should pass
npm run test:isolation
```

---

### 📋 Project Manager
**This Week:** Lock 5 decisions
```
Document these & get client sign-off:
[ ] D-1: VPS + cPanel/WHM? YES / NO / DEFER
[ ] D-2: Database-per-company? YES / NO / DEFER
[ ] D-11: cPanel Pro tier? YES / NO / DEFER
[ ] D-3: Staff get cPanel access? YES / NO / DEFER
[ ] D-13: Store passwords or sessions? STORE / SESSIONS / DEFER
```

---

## Critical Commands

### Check if everything is working
```bash
# SSH to server
ssh user@prod-server

# Check all services
sudo systemctl status postgresql
sudo systemctl status nginx
sudo systemctl status cPanel  # or WHM

# Check HTTPS
curl -I https://admin.yourdomain.com

# Check database
psql -U test_co1_user -d test_co1_db -c "SELECT 1;"

# Check Company 1 API
curl http://localhost:5001/health

# Run isolation tests
npm run test:isolation
```

---

## Weekly Standup Questions

Ask these every Monday:

1. **What did you complete last week?**
2. **What are you working on this week?**
3. **What's blocking you?**
4. **Is isolation still working?** (QA checks CT-01 to CT-17)
5. **Any security concerns?**

---

## Folder Map (Quick Reference)

| Folder | What | Owner |
|---|---|---|
| `control-api/src/` | Super Admin backend | Backend |
| `control-web/src/` | Super Admin frontend | Frontend |
| `company-api/src/` | Company API | Backend |
| `company-web/src/` | Company web | Frontend |
| `infrastructure/ssl/` | SSL certs | DevOps |
| `infrastructure/nginx/` | Reverse proxy | DevOps |
| `infrastructure/tests/` | Isolation tests | QA |
| `infrastructure/monitoring/` | Prometheus + Grafana | DevOps |
| `infrastructure/backup/` | Backup scripts | DevOps |
| `infrastructure/provision-company/` | Manual provision steps | DevOps |

---

## Environment Variables (Checklist)

### control-api/.env
```
PORT=4000
DATABASE_URL=postgres://user:pass@localhost:5432/control_db
JWT_SECRET=<64-char random string>
NODE_ENV=production
```

### company-api/.env.company1
```
PORT=5001
COMPANY_ID=company_1
DATABASE_URL=postgres://co1_user:pass@localhost:5432/co1_db
JWT_SECRET=<64-char random string>
CONTROL_API_URL=https://admin.yourdomain.com
```

### company-web/.env
```
VITE_API_URL=https://company1.yourdomain.com
VITE_COMPANY_NAME=Company One
```

---

## Ports Quick Reference

| Service | Port | URL |
|---|---|---|
| Control API | 4000 | http://localhost:4000 |
| Control Web | 3000 | http://localhost:3000 |
| Company 1 API | 5001 | http://localhost:5001 |
| Company 1 Web | 3001 | http://localhost:3001 |
| Company 2 API | 5002 | http://localhost:5002 |
| Company 3 API | 5003 | http://localhost:5003 |
| Company 4 API | 5004 | http://localhost:5004 |
| Prometheus | 9090 | http://localhost:9090 |
| Grafana | 3100 | http://localhost:3100 |
| PostgreSQL | 5432 | localhost:5432 |

---

## Default Test Logins

### Super Admin Portal (http://localhost:3000)
```
Email:    admin@platform.com
Password: Admin@123456
```

### Company 1 Staff (http://localhost:3001)
```
Email:    staff@company1.com
Password: Staff@123456
```

### Company 1 Customer (http://localhost:3001)
```
Email:    customer1@company1.com
Password: Password@123
```

---

## When Something Goes Wrong

### API won't start
```bash
# Check logs
npm run dev 2>&1 | tail -20

# Check if port is in use
lsof -i :5001

# Kill process
pkill -f "node.*company-api"

# Restart
npm run dev:co1
```

### Database connection error
```bash
# Check PostgreSQL is running
sudo systemctl status postgresql

# Test connection
psql -U co1_user -d co1_db -c "SELECT 1;"

# Check database exists
psql -U postgres -c "\l"
```

### Isolation test fails
```bash
# Run diagnostic
psql -U test_co1_user -d test_co2_db -c "SELECT 1;"
# If this returns ANY data, isolation is broken
# If it says "permission denied", isolation is working ✓
```

### SSL certificate not working
```bash
# Check certificate
sudo openssl x509 -in /etc/letsencrypt/live/admin.yourdomain.com/fullchain.pem -text -noout

# Test renewal
sudo certbot renew --dry-run

# Check Nginx config
sudo nginx -t
```

### Nginx not routing traffic
```bash
# Check Nginx is running
sudo systemctl status nginx

# Check config
sudo nginx -t

# View error log
sudo tail -f /var/log/nginx/error.log

# Restart
sudo systemctl restart nginx
```

---

## Slack Notifications

When you hit a blocker or need help, post to #engineering:

```
🚨 BLOCKER
Feature: [describe what you're building]
Issue: [what went wrong]
Error: [stack trace or log output]
Blocking: [who else this impacts]
Help needed: [what kind of help]
```

---

## Success Checklist (Each Week)

### Week 1
- [ ] All 5 decisions locked in
- [ ] SSH access verified
- [ ] PostgreSQL running
- [ ] SSL certificates installed
- [ ] Database isolation tested
- [ ] Nginx reverse proxy working
- [ ] All domains responding on HTTPS
- [ ] Team trained on provisioning steps

### Week 2
- [ ] Company 1 database created
- [ ] Company 1 API running
- [ ] Company 1 web deployed
- [ ] Login works (staff + customer)
- [ ] Dashboard displays without errors
- [ ] All isolation tests pass (CT-01 to CT-17)
- [ ] Ready to automate provisioning

### Weeks 3–5
- [ ] Provisioning job table created
- [ ] Provisioning service built (all 10 steps)
- [ ] API endpoint working
- [ ] UI shows real-time progress
- [ ] Company 2 provisions successfully (automated)
- [ ] Company 3 provisions successfully (automated)
- [ ] Isolation tests still pass
- [ ] Ready for monitoring setup

### Week 6
- [ ] Prometheus + Grafana deployed
- [ ] Health endpoints on all APIs
- [ ] Dashboards showing metrics
- [ ] Alerts configured in Slack
- [ ] Ready for backups

### Weeks 7–8
- [ ] Backup scripts created
- [ ] Backups running on schedule
- [ ] Restore testing passes
- [ ] Ready for security audit

### Week 9
- [ ] Isolation tests automated and passing
- [ ] DAST scan done
- [ ] TLS grade is A+
- [ ] No secrets in git
- [ ] Ready for go-live

### Week 10
- [ ] UAT with client complete
- [ ] Cutover procedure ready
- [ ] On-call team assigned
- [ ] Runbooks handed over
- [ ] 🎉 GO-LIVE

---

## Need More Details?

| Question | File |
|---|---|
| Where do I put my files? | FOLDER_STRUCTURE.md |
| What do I build each week? | IMPLEMENTATION_ROADMAP.md |
| What's my daily checklist? | WEEK1_CHECKLIST.md |
| How do I deploy to production? | infrastructure/DEPLOYMENT_HTTPS.md |
| How do I test isolation? | infrastructure/tests/isolation.test.js |
| How do I provision a company? | infrastructure/provision-company/manual-checklist.md |

---

