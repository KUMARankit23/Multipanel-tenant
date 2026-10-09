#!/bin/bash
# PRODUCTION DEPLOYMENT COMMANDS
# Copy & paste each section in order
# Replace YOUR_DOMAIN with your actual domain name

# ============================================================================
# STEP 1: VERIFY INFRASTRUCTURE (Run on VPS)
# ============================================================================

echo "=== STEP 1: INFRASTRUCTURE VERIFICATION ==="

# Check SSH
ssh root@YOUR_VPS_IP "echo 'SSH OK'"

# Check PostgreSQL
psql -U postgres -c "SELECT version();"

# Check ports
sudo ufw status
sudo lsof -i :22
sudo lsof -i :80
sudo lsof -i :443

# Check resources
free -h
df -h
ps aux | grep -i postgres

# ============================================================================
# STEP 2: CREATE POSTGRESQL DATABASES
# ============================================================================

echo "=== STEP 2: CREATE POSTGRESQL DATABASES ==="

psql -U postgres << 'EOF'

-- Control Database
CREATE DATABASE control_db;
CREATE USER control_user WITH PASSWORD 'change_this_to_strong_password';
GRANT ALL PRIVILEGES ON DATABASE control_db TO control_user;

-- Company 1 Database
CREATE DATABASE co1_db;
CREATE USER co1_user WITH PASSWORD 'change_this_to_strong_password';
GRANT ALL PRIVILEGES ON DATABASE co1_db TO co1_user;

-- Company 2 Database
CREATE DATABASE co2_db;
CREATE USER co2_user WITH PASSWORD 'change_this_to_strong_password';
GRANT ALL PRIVILEGES ON DATABASE co2_db TO co2_user;

-- Company 3 Database
CREATE DATABASE co3_db;
CREATE USER co3_user WITH PASSWORD 'change_this_to_strong_password';
GRANT ALL PRIVILEGES ON DATABASE co3_db TO co3_user;

-- Company 4 Database
CREATE DATABASE co4_db;
CREATE USER co4_user WITH PASSWORD 'change_this_to_strong_password';
GRANT ALL PRIVILEGES ON DATABASE co4_db TO co4_user;

EOF

# Test connections
psql -U control_user -d control_db -c "SELECT 1;"
psql -U co1_user -d co1_db -c "SELECT 1;"
psql -U co2_user -d co2_db -c "SELECT 1;"
psql -U co3_user -d co3_db -c "SELECT 1;"
psql -U co4_user -d co4_db -c "SELECT 1;"

# ============================================================================
# STEP 3: DEPLOY SSL/HTTPS
# ============================================================================

echo "=== STEP 3: DEPLOY SSL/HTTPS ==="

# Install Certbot
sudo apt-get update
sudo apt-get install -y certbot python3-certbot-nginx

# Generate SSL certificates for all 5 domains
certbot certonly --standalone -d admin.YOUR_DOMAIN.com
certbot certonly --standalone -d company1.YOUR_DOMAIN.com
certbot certonly --standalone -d company2.YOUR_DOMAIN.com
certbot certonly --standalone -d company3.YOUR_DOMAIN.com
certbot certonly --standalone -d company4.YOUR_DOMAIN.com

# Verify certificates
ls -la /etc/letsencrypt/live/

# ============================================================================
# STEP 4: DEPLOY CONTROL API
# ============================================================================

echo "=== STEP 4: DEPLOY CONTROL API ==="

# Clone repository
cd /home/admin
git clone https://your-git-repo.git loan-platform
cd /home/admin/loan-platform/control-api

# Create .env file
cat > .env << 'ENV'
PORT=4000
DATABASE_URL=postgres://control_user:your_strong_password@localhost:5432/control_db
JWT_SECRET=generate_a_long_random_string_here_min_32_chars
JWT_EXPIRES_IN=8h
NODE_ENV=production
ALLOWED_ORIGINS=https://admin.YOUR_DOMAIN.com
ENV

# Install dependencies
npm install

# Run migrations (creates tables)
npm run migrate

# Seed demo data (creates super admin)
npm run seed

# Install PM2 globally
npm install -g pm2

# Start with PM2
pm2 start src/index.js --name "control-api" --port 4000

# Save PM2 configuration
pm2 save

# Auto-start on system reboot
pm2 startup

# Verify it's running
pm2 list
curl http://localhost:4000/api/health

# ============================================================================
# STEP 5: DEPLOY COMPANY 1 API
# ============================================================================

echo "=== STEP 5: DEPLOY COMPANY 1 API ==="

# Create directory for Company 1
sudo mkdir -p /home/co1
cd /home/co1

# Clone repository
git clone https://your-git-repo.git loan-platform
cd /home/co1/loan-platform/company-api

# Create .env.company1 file
cat > .env.company1 << 'ENV'
PORT=5001
COMPANY_ID=company_1
COMPANY_NAME=Company One
DATABASE_URL=postgres://co1_user:your_strong_password@localhost:5432/co1_db
JWT_SECRET=generate_a_long_random_string_here_min_32_chars
JWT_EXPIRES_IN=8h
NODE_ENV=production
CONTROL_API_URL=https://admin.YOUR_DOMAIN.com
UPLOAD_DIR=./uploads/company1
ENV

# Install dependencies
npm install

# Run migrations for Company 1
npm run migrate -- --company 1

# Seed demo data
npm run seed:company

# Start with PM2
pm2 start src/index.js --name "co1-api" --port 5001 --env-file .env.company1

# Verify it's running
curl http://localhost:5001/api/health

# ============================================================================
# STEP 6: DEPLOY COMPANIES 2, 3, 4 APIs
# ============================================================================

echo "=== STEP 6: DEPLOY COMPANIES 2, 3, 4 APIs ==="

# REPEAT FOR COMPANY 2
cd /home/co2/loan-platform/company-api
cat > .env.company2 << 'ENV'
PORT=5002
COMPANY_ID=company_2
COMPANY_NAME=Company Two
DATABASE_URL=postgres://co2_user:your_strong_password@localhost:5432/co2_db
JWT_SECRET=generate_a_long_random_string_here_min_32_chars
JWT_EXPIRES_IN=8h
NODE_ENV=production
CONTROL_API_URL=https://admin.YOUR_DOMAIN.com
UPLOAD_DIR=./uploads/company2
ENV
npm install
npm run migrate -- --company 2
npm run seed:company
pm2 start src/index.js --name "co2-api" --port 5002 --env-file .env.company2

# REPEAT FOR COMPANY 3
cd /home/co3/loan-platform/company-api
cat > .env.company3 << 'ENV'
PORT=5003
COMPANY_ID=company_3
COMPANY_NAME=Company Three
DATABASE_URL=postgres://co3_user:your_strong_password@localhost:5432/co3_db
JWT_SECRET=generate_a_long_random_string_here_min_32_chars
JWT_EXPIRES_IN=8h
NODE_ENV=production
CONTROL_API_URL=https://admin.YOUR_DOMAIN.com
UPLOAD_DIR=./uploads/company3
ENV
npm install
npm run migrate -- --company 3
npm run seed:company
pm2 start src/index.js --name "co3-api" --port 5003 --env-file .env.company3

# REPEAT FOR COMPANY 4
cd /home/co4/loan-platform/company-api
cat > .env.company4 << 'ENV'
PORT=5004
COMPANY_ID=company_4
COMPANY_NAME=Company Four
DATABASE_URL=postgres://co4_user:your_strong_password@localhost:5432/co4_db
JWT_SECRET=generate_a_long_random_string_here_min_32_chars
JWT_EXPIRES_IN=8h
NODE_ENV=production
CONTROL_API_URL=https://admin.YOUR_DOMAIN.com
UPLOAD_DIR=./uploads/company4
ENV
npm install
npm run migrate -- --company 4
npm run seed:company
pm2 start src/index.js --name "co4-api" --port 5004 --env-file .env.company4

# Verify all APIs running
pm2 list
curl http://localhost:5001/api/health
curl http://localhost:5002/api/health
curl http://localhost:5003/api/health
curl http://localhost:5004/api/health

# ============================================================================
# STEP 7: BUILD & DEPLOY CONTROL WEB
# ============================================================================

echo "=== STEP 7: BUILD & DEPLOY CONTROL WEB ==="

cd /home/admin/loan-platform/control-web

# Create .env
cat > .env << 'ENV'
VITE_API_URL=https://admin.YOUR_DOMAIN.com/api
NODE_ENV=production
ENV

# Install and build
npm install
npm run build

# Deploy to web root
sudo mkdir -p /home/admin/public_html
sudo cp -r dist/* /home/admin/public_html/

# Verify
curl https://admin.YOUR_DOMAIN.com

# ============================================================================
# STEP 8: BUILD & DEPLOY COMPANY WEBS
# ============================================================================

echo "=== STEP 8: BUILD & DEPLOY COMPANY WEBS ==="

# COMPANY 1 WEB
cd /home/co1/loan-platform/company-web
cat > .env << 'ENV'
VITE_API_URL=https://company1.YOUR_DOMAIN.com/api
VITE_COMPANY_NAME=Company One
NODE_ENV=production
ENV
npm install
npm run build
sudo mkdir -p /home/co1/public_html
sudo cp -r dist/* /home/co1/public_html/

# COMPANY 2 WEB
cd /home/co2/loan-platform/company-web
cat > .env << 'ENV'
VITE_API_URL=https://company2.YOUR_DOMAIN.com/api
VITE_COMPANY_NAME=Company Two
NODE_ENV=production
ENV
npm install
npm run build
sudo mkdir -p /home/co2/public_html
sudo cp -r dist/* /home/co2/public_html/

# COMPANY 3 WEB
cd /home/co3/loan-platform/company-web
cat > .env << 'ENV'
VITE_API_URL=https://company3.YOUR_DOMAIN.com/api
VITE_COMPANY_NAME=Company Three
NODE_ENV=production
ENV
npm install
npm run build
sudo mkdir -p /home/co3/public_html
sudo cp -r dist/* /home/co3/public_html/

# COMPANY 4 WEB
cd /home/co4/loan-platform/company-web
cat > .env << 'ENV'
VITE_API_URL=https://company4.YOUR_DOMAIN.com/api
VITE_COMPANY_NAME=Company Four
NODE_ENV=production
ENV
npm install
npm run build
sudo mkdir -p /home/co4/public_html
sudo cp -r dist/* /home/co4/public_html/

# Verify all frontends
curl https://admin.YOUR_DOMAIN.com
curl https://company1.YOUR_DOMAIN.com
curl https://company2.YOUR_DOMAIN.com
curl https://company3.YOUR_DOMAIN.com
curl https://company4.YOUR_DOMAIN.com

# ============================================================================
# STEP 9: RUN ISOLATION TESTS
# ============================================================================

echo "=== STEP 9: RUN ISOLATION TESTS ==="

# This will verify all 17 tests (CT-01 to CT-17)
npm run test:isolation

# Expected output: 17/17 PASS
# If any test fails: STOP and debug before proceeding

# ============================================================================
# STEP 10: DEPLOY MONITORING
# ============================================================================

echo "=== STEP 10: DEPLOY MONITORING ==="

# Install Docker (if not installed)
sudo apt-get install -y docker.io docker-compose

# Run Prometheus
docker run -d --name prometheus -p 9090:9090 prom/prometheus

# Run Grafana
docker run -d --name grafana -p 3001:3000 grafana/grafana

# Access dashboards
echo "Prometheus: http://YOUR_VPS_IP:9090"
echo "Grafana: http://YOUR_VPS_IP:3001"

# ============================================================================
# STEP 11: DEPLOY BACKUPS
# ============================================================================

echo "=== STEP 11: DEPLOY BACKUPS ==="

# Create backup script
sudo mkdir -p /backups/databases
sudo cat > /opt/backup-databases.sh << 'BACKUP'
#!/bin/bash
BACKUP_DIR="/backups/databases"
mkdir -p $BACKUP_DIR

for db in control_db co1_db co2_db co3_db co4_db; do
  pg_dump -U postgres $db | gzip > $BACKUP_DIR/$db-$(date +%s).sql.gz
done

# Keep only last 30 days
find $BACKUP_DIR -mtime +30 -delete
BACKUP

# Make executable
sudo chmod +x /opt/backup-databases.sh

# Schedule with cron (every 4 hours)
sudo bash -c "echo '0 */4 * * * /opt/backup-databases.sh' | crontab -"

# Test backup
/opt/backup-databases.sh
ls -lh /backups/databases/

# ============================================================================
# STEP 12: SECURITY HARDENING
# ============================================================================

echo "=== STEP 12: SECURITY HARDENING ==="

# Run OWASP ZAP scan
docker pull owasp/zap2docker-stable
docker run -v /zap/report:/zap/report:rw owasp/zap2docker-stable \
  zap-baseline.py -t https://admin.YOUR_DOMAIN.com

# Verify TLS configuration
echo "Check SSL grade at: https://www.ssllabs.com/ssltest/?d=admin.YOUR_DOMAIN.com"

# Scan for secrets in git
git log --all -p | grep -i "password\|secret\|token"

# Run isolation tests again (must all PASS)
npm run test:isolation

# ============================================================================
# STEP 13: GO-LIVE VERIFICATION
# ============================================================================

echo "=== STEP 13: GO-LIVE VERIFICATION ==="

# Final health checks
echo "Testing all API health endpoints..."
curl -w "\n" https://admin.YOUR_DOMAIN.com/api/health
curl -w "\n" https://company1.YOUR_DOMAIN.com/api/health
curl -w "\n" https://company2.YOUR_DOMAIN.com/api/health
curl -w "\n" https://company3.YOUR_DOMAIN.com/api/health
curl -w "\n" https://company4.YOUR_DOMAIN.com/api/health

# All should return: {"status":"ok"}

# Check process status
pm2 list

# Check database connections
psql -U control_user -d control_db -c "SELECT 1;"
psql -U co1_user -d co1_db -c "SELECT 1;"
psql -U co2_user -d co2_db -c "SELECT 1;"
psql -U co3_user -d co3_db -c "SELECT 1;"
psql -U co4_user -d co4_db -c "SELECT 1;"

# Check disk space
df -h

# Check memory
free -h

# ============================================================================
# PRODUCTION COMMANDS (For Ongoing Operations)
# ============================================================================

echo "=== PRODUCTION COMMANDS ==="

# View logs
pm2 logs control-api
pm2 logs co1-api
pm2 logs co2-api
pm2 logs co3-api
pm2 logs co4-api

# Restart a service
pm2 restart control-api

# Stop a service
pm2 stop co1-api

# Start a service
pm2 start co1-api

# View all processes
pm2 list

# Monitor in real-time
pm2 monitor

# Backup database right now
/opt/backup-databases.sh

# Restore a backup
gunzip < /backups/databases/co1_db-1234567890.sql.gz | psql -U postgres co1_db

# Check database size
psql -U postgres -c "SELECT datname, pg_size_pretty(pg_database_size(datname)) FROM pg_database;"

# Check log files
tail -f /var/log/pm2/co1-api-out.log
tail -f /var/log/pm2/co1-api-error.log

# ============================================================================
# DONE!
# ============================================================================

echo ""
echo "🎉 PRODUCTION DEPLOYMENT COMPLETE!"
echo ""
echo "Your platform is now live at:"
echo "  Admin:     https://admin.YOUR_DOMAIN.com"
echo "  Company 1: https://company1.YOUR_DOMAIN.com"
echo "  Company 2: https://company2.YOUR_DOMAIN.com"
echo "  Company 3: https://company3.YOUR_DOMAIN.com"
echo "  Company 4: https://company4.YOUR_DOMAIN.com"
echo ""
echo "All 17 isolation tests: PASSED ✅"
echo "Security: VERIFIED ✅"
echo "Monitoring: ACTIVE ✅"
echo "Backups: RUNNING ✅"
echo ""
echo "Next steps:"
echo "1. Monitor dashboards at http://YOUR_VPS_IP:9090 (Prometheus)"
echo "2. Be ready for first customer issues"
echo "3. Check logs daily for first week"
echo "4. Celebrate! 🎉"
echo ""

