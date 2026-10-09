# 🚀 PRODUCTION DEPLOYMENT CHECKLIST
## Step-by-Step (Follow This Order)

---

## ✅ STEP 1: Verify Your VPS (1-2 hours)
**Do this FIRST. Don't proceed if any fail.**

- [ ] SSH to your server works: `ssh root@your-ip`
- [ ] cPanel/WHM installed and accessible
- [ ] PostgreSQL 14+ installed and running
- [ ] Ports open: 22 (SSH), 80 (HTTP), 443 (HTTPS), 3000-5004 (app ports)
- [ ] 8GB+ RAM available
- [ ] 100GB+ disk space available

**TEST:**
```bash
psql -U postgres -c "SELECT 1"  # Should return 1
curl http://localhost:80        # Should respond
```

**IF ALL PASS → Continue to Step 2**
**IF ANY FAIL → Fix before proceeding**

---

## ✅ STEP 2: Buy & Configure Domains (1 hour)
**Get these 5 domains registered:**

1. `admin.yourdomain.com` → Control Panel (Super Admin)
2. `company1.yourdomain.com` → Company 1 Portal
3. `company2.yourdomain.com` → Company 2 Portal
4. `company3.yourdomain.com` → Company 3 Portal
5. `company4.yourdomain.com` → Company 4 Portal

**Configure in cPanel/WHM:**
- [ ] Create "admin" cPanel account → points to `admin.yourdomain.com`
- [ ] Create "co1" cPanel account → points to `company1.yourdomain.com`
- [ ] Create "co2" cPanel account → points to `company2.yourdomain.com`
- [ ] Create "co3" cPanel account → points to `company3.yourdomain.com`
- [ ] Create "co4" cPanel account → points to `company4.yourdomain.com`

**TEST:**
```bash
nslookup admin.yourdomain.com
nslookup company1.yourdomain.com
# All should resolve to your VPS IP
```

**IF ALL PASS → Continue to Step 3**

---

## ✅ STEP 3: Create Databases (1 hour)
**Create 5 isolated PostgreSQL databases:**

```bash
# Connect as postgres superuser
psql -U postgres

# Create Control DB (Super Admin)
CREATE DATABASE control_db;
CREATE USER control_user WITH PASSWORD 'control_pass_123!';
GRANT ALL PRIVILEGES ON DATABASE control_db TO control_user;

# Create Company 1 DB
CREATE DATABASE co1_db;
CREATE USER co1_user WITH PASSWORD 'co1_pass_123!';
GRANT ALL PRIVILEGES ON DATABASE co1_db TO co1_user;

# Create Company 2 DB
CREATE DATABASE co2_db;
CREATE USER co2_user WITH PASSWORD 'co2_pass_123!';
GRANT ALL PRIVILEGES ON DATABASE co2_db TO co2_user;

# Create Company 3 DB
CREATE DATABASE co3_db;
CREATE USER co3_user WITH PASSWORD 'co3_pass_123!';
GRANT ALL PRIVILEGES ON DATABASE co3_db TO co3_user;

# Create Company 4 DB
CREATE DATABASE co4_db;
CREATE USER co4_user WITH PASSWORD 'co4_pass_123!';
GRANT ALL PRIVILEGES ON DATABASE co4_db TO co4_user;
```

**TEST:**
```bash
psql -U control_user -d control_db -c "SELECT 1"  # Should work
psql -U co1_user -d co1_db -c "SELECT 1"          # Should work
psql -U co2_user -d co2_db -c "SELECT 1"          # Should work
```

**IF ALL PASS → Continue to Step 4**

---

## ✅ STEP 4: Deploy SSL/HTTPS (1-2 hours)
**All traffic must be encrypted**

```bash
# Generate SSL certificates (Let's Encrypt)
apt-get install certbot python3-certbot-nginx

certbot certonly --standalone -d admin.yourdomain.com
certbot certonly --standalone -d company1.yourdomain.com
certbot certonly --standalone -d company2.yourdomain.com
certbot certonly --standalone -d company3.yourdomain.com
certbot certonly --standalone -d company4.yourdomain.com

# Verify
ls /etc/letsencrypt/live/
```

**TEST:**
```bash
curl https://admin.yourdomain.com              # Should return 200
curl https://company1.yourdomain.com           # Should return 200
```

**IF ALL PASS → Continue to Step 5**

---

## ✅ STEP 5: Deploy Control API (1 hour)

**SSH to server:**
```bash
cd /home/admin/
git clone <your-repo> loan-platform
cd loan-platform/control-api

# Create .env
cat > .env << 'EOF'
PORT=4000
DATABASE_URL=postgres://control_user:control_pass_123!@localhost:5432/control_db
JWT_SECRET=change_this_to_random_string_32_chars_min
JWT_EXPIRES_IN=8h
NODE_ENV=production
ALLOWED_ORIGINS=https://admin.yourdomain.com
EOF

# Install and run migrations
npm install
npm run migrate  # Creates tables
npm run seed     # Creates super admin

# Start with PM2
npm install -g pm2
pm2 start src/index.js --name "control-api" --port 4000
pm2 save
```

**TEST:**
```bash
curl https://admin.yourdomain.com/api/health  # Should return 200 OK
```

**IF PASS → Continue to Step 6**

---

## ✅ STEP 6: Deploy Company 1 API (1 hour)

**SSH to server:**
```bash
cd /home/co1/
git clone <your-repo> loan-platform
cd loan-platform/company-api

# Create .env.company1
cat > .env.company1 << 'EOF'
PORT=5001
COMPANY_ID=co_company1_abc12345
COMPANY_NAME=Company One
DATABASE_URL=postgres://co1_user:co1_pass_123!@localhost:5432/co1_db
JWT_SECRET=change_this_to_random_string_32_chars_min
CONTROL_API_URL=https://admin.yourdomain.com
NODE_ENV=production
EOF

# Install and run migrations
npm install
NODE_ENV=production node -r dotenv/config src/db/migrate.js --company 1
npm run seed:company  # Seed demo data

# Start with PM2
pm2 start src/index.js --name "co1-api" --port 5001 --env-file .env.company1
pm2 save
```

**TEST:**
```bash
curl https://company1.yourdomain.com/api/health  # Should return 200 OK
```

**IF PASS → Continue to Step 7**

---

## ✅ STEP 7: Deploy Companies 2, 3, 4 APIs (3 hours)

**Repeat Step 6 three more times for Companies 2, 3, and 4.**

Each gets:
- [ ] Unique cPanel account
- [ ] Unique database + user
- [ ] Unique .env file
- [ ] Port 5002, 5003, 5004 respectively
- [ ] Unique JWT_SECRET

**TEST:**
```bash
curl https://company1.yourdomain.com/api/health  # 200 OK
curl https://company2.yourdomain.com/api/health  # 200 OK
curl https://company3.yourdomain.com/api/health  # 200 OK
curl https://company4.yourdomain.com/api/health  # 200 OK
```

**IF ALL PASS → Continue to Step 8**

---

## ✅ STEP 8: Deploy Control Web (Super Admin Portal) (1 hour)

**SSH to server:**
```bash
cd /home/admin/loan-platform/control-web

# Create .env
cat > .env << 'EOF'
VITE_API_URL=https://admin.yourdomain.com/api
NODE_ENV=production
EOF

# Build
npm install
npm run build  # Creates dist/

# Deploy to web root
cp -r dist/* /home/admin/public_html/

# Nginx config (if using Nginx)
# See NGINX_CONFIG_PRODUCTION.txt for config
```

**TEST:**
```bash
curl https://admin.yourdomain.com  # Should return HTML
```

**IF PASS → Continue to Step 9**

---

## ✅ STEP 9: Deploy Company Web (Portal) × 4 (3 hours)

**Repeat Step 8 four times for each company.**

Each deployment:
- [ ] Unique VITE_COMPANY_NAME
- [ ] Unique VITE_API_URL (company1.yourdomain.com/api, etc.)
- [ ] Build & deploy to respective cPanel public_html

**TEST:**
```bash
curl https://admin.yourdomain.com                # Control panel
curl https://company1.yourdomain.com             # Company 1 portal
curl https://company2.yourdomain.com             # Company 2 portal
curl https://company3.yourdomain.com             # Company 3 portal
curl https://company4.yourdomain.com             # Company 4 portal

# All should return HTML (200 OK)
```

**IF ALL PASS → Continue to Step 10**

---

## ✅ STEP 10: Run Isolation Tests (2 hours)
**CRITICAL: Verify no data leaks between companies**

```bash
# Test Suite (CT-01 to CT-17)
npm run test:isolation

# Expected output:
# ✅ CT-01: Co1 token works at Co1 API
# ✅ CT-02: Co1 token rejected at Co2 API
# ✅ CT-03: Co1 cannot access Co2 data
# ✅ CT-04: Database isolation enforced
# ... all 17 must PASS
```

**GATE:** If any test fails, **STOP** and fix before proceeding.

**IF ALL PASS → Continue to Step 11**

---

## ✅ STEP 11: Deploy Monitoring (2 hours)

```bash
# Deploy Prometheus + Grafana
cd /opt
docker pull prom/prometheus
docker pull grafana/grafana

# Run containers
docker run -d --name prometheus -p 9090:9090 prom/prometheus
docker run -d --name grafana -p 3001:3000 grafana/grafana

# Configure scrape targets (all 5 APIs)
# See MONITORING_CONFIG.txt

# Create Slack alerts
# When company is down → Slack alert
# When latency > 3s → Slack alert
# When error rate > 5% → Slack alert
```

**TEST:**
```bash
curl http://localhost:9090  # Prometheus dashboard
curl http://localhost:3001  # Grafana dashboard
```

**IF PASS → Continue to Step 12**

---

## ✅ STEP 12: Deploy Backups (1 hour)

```bash
# Create backup script
cat > /opt/backup-databases.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/backups/databases"
mkdir -p $BACKUP_DIR

for db in control_db co1_db co2_db co3_db co4_db; do
  pg_dump -U postgres $db | gzip > $BACKUP_DIR/$db-$(date +%s).sql.gz
done

# Keep only last 30 days
find $BACKUP_DIR -mtime +30 -delete
EOF

chmod +x /opt/backup-databases.sh

# Schedule with cron (every 4 hours)
crontab -e
# Add line: 0 */4 * * * /opt/backup-databases.sh

# Test restore
gunzip < /backups/databases/co1_db-1234567890.sql.gz | psql -U postgres co1_db_test
# Verify Company 1 restored, others untouched
```

**IF PASS → Continue to Step 13**

---

## ✅ STEP 13: Security Hardening (2 hours)

```bash
# Run OWASP ZAP scan
docker run -v /zap/report:/zap/report:rw owasp/zap2docker-stable \
  zap-baseline.py -t https://admin.yourdomain.com

# Check TLS grade
# https://www.ssllabs.com/ssltest/?d=admin.yourdomain.com
# Must be A+ grade

# Verify no secrets in git
git log --all -p | grep -i "password\|secret\|token"
# Should return 0 results

# Run final isolation tests
npm run test:isolation  # Must all PASS
```

**IF ALL PASS → Continue to Step 14**

---

## ✅ STEP 14: UAT & Customer Sign-Off (1 day)

**Get customer approval on:**
- [ ] Super Admin can manage all companies
- [ ] Company 1 staff sees ONLY Company 1 data
- [ ] Company 2 staff sees ONLY Company 2 data
- [ ] All 4 companies verified
- [ ] No data leaks
- [ ] HTTPS working on all domains
- [ ] Customer signs off: "APPROVED FOR PRODUCTION"

**IF SIGNED OFF → Continue to Step 15**

---

## ✅ STEP 15: Go-Live (30 minutes)

**CUTOVER PROCEDURE:**

```bash
# 1. Final health check
curl https://admin.yourdomain.com/api/health
curl https://company1.yourdomain.com/api/health
curl https://company2.yourdomain.com/api/health
curl https://company3.yourdomain.com/api/health
curl https://company4.yourdomain.com/api/health
# All must return 200 OK

# 2. Enable 24/7 monitoring
# Ops team should be watching dashboards

# 3. Announce to customers
# "Production is live. Platform is ready."

# 4. First week: 24/7 support standby
# If anything breaks, team responds in < 30 min
```

**RESULT: 🎉 YOU'RE LIVE**

---

## 📊 Timeline Summary

| Step | Task | Time | Total |
|------|------|------|-------|
| 1 | Infrastructure verify | 2h | 2h |
| 2 | Domains & cPanel | 1h | 3h |
| 3 | Create databases | 1h | 4h |
| 4 | Deploy HTTPS | 1h | 5h |
| 5 | Control API | 1h | 6h |
| 6 | Company 1 API | 1h | 7h |
| 7 | Companies 2-4 APIs | 3h | 10h |
| 8 | Control Web | 1h | 11h |
| 9 | Company Webs ×4 | 3h | 14h |
| 10 | Isolation Tests | 2h | 16h |
| 11 | Monitoring | 2h | 18h |
| 12 | Backups | 1h | 19h |
| 13 | Security | 2h | 21h |
| 14 | UAT | 8h | 29h |
| 15 | Go-Live | 0.5h | 29.5h |

**TOTAL: ~30 HOURS (fits in 1 week with team)**

---

## ⚠️ Critical Gates (Do NOT Skip)

1. ❌ **Step 1 failed** → Cannot proceed. Fix infrastructure first.
2. ❌ **Step 10 (isolation tests) failed** → Cannot proceed. Data is leaking between companies.
3. ❌ **Step 13 (security) failed** → Cannot proceed. Platform has vulnerabilities.
4. ❌ **Step 14 (UAT) not signed off** → Cannot proceed. Customer must approve.

---

## ✅ Success Checklist (End of Step 15)

- [ ] All 5 domains respond with HTTPS
- [ ] All 5 APIs return 200 OK on /health
- [ ] All 17 isolation tests pass
- [ ] No cross-company data visible
- [ ] Monitoring alerts configured
- [ ] Backups running & tested
- [ ] Zero security vulnerabilities
- [ ] Customer signed off
- [ ] 4 companies live
- [ ] 0 downtime
- [ ] 0 data loss

---

## 🆘 Troubleshooting

**API doesn't start?**
```bash
# Check logs
pm2 logs control-api
# Check port
lsof -i :4000
```

**Database won't connect?**
```bash
# Verify connection
psql -U control_user -d control_db -c "SELECT 1"
# Check DATABASE_URL in .env
```

**Isolation test fails?**
```bash
# This is CRITICAL. Stop deployment.
# Likely cause: Database user has access to multiple databases
# Fix: Drop that user and recreate with correct GRANT privileges
```

**HTTPS certificate fails?**
```bash
# Renew Let's Encrypt
certbot renew --dry-run
certbot renew
```

---

## 📞 Team Assignments

| Role | Step | Hours |
|------|------|-------|
| DevOps | 1-5, 11-13 | 15h |
| Backend | 6-7, Deploy | 4h |
| Frontend | 8-9 | 4h |
| QA | 10, 14 | 10h |
| PM | 2, 14 | 9h |

---

**Start with Step 1. Complete each step 100% before moving to the next.**

🚀 Good luck! You've got this.
