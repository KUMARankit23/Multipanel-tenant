# Week 1 Foundation Checklist

**Goal:** Set up the foundation so Company 1 can be manually provisioned by end of week.

## Daily Standup Questions
- What did you complete yesterday?
- What are you working on today?
- Any blockers?
- Any issues with isolation?

---

## Monday: Infrastructure Verification

### DevOps Tasks (4–5 hours)

```
[ ] SSH into production server
    Command: ssh user@your_server_ip
    Check: Can you connect without password? Is SSH key-only access working?

[ ] Verify cPanel/WHM installed
    Command: which cPanel
    Check: Returns /usr/local/cpanel/bin/cPanelAuth (or similar)

[ ] Test WHM API connectivity
    Command: /usr/local/cpanel/bin/uapi --output=jsonraw User list_accounts
    Check: Returns list of existing cPanel accounts (or empty array)

[ ] Verify PostgreSQL installed and running
    Command: sudo systemctl status postgresql
    Check: Shows "active (running)"

[ ] Create test database
    Command: sudo -u postgres psql -c "CREATE DATABASE test_db;"
    Check: No error message

[ ] Check ports 80, 443, 22 open
    Command: sudo ufw status (or iptables -L)
    Check: Port 80, 443, 22 should be ALLOW

[ ] Verify free disk space
    Command: df -h /
    Check: At least 100GB free

[ ] Set up SSH key-only access
    Command: sudo nano /etc/ssh/sshd_config
    Change: PasswordAuthentication no
    Restart: sudo systemctl restart sshd
    Check: Can still SSH? Yes? ✓

[ ] Document server access credentials
    Save to secure location (password manager, not git):
    - Server IP
    - SSH key path
    - WHM API token
    - postgres password
```

**Blocker:** If any of these fail, **STOP** and fix before proceeding.

---

## Monday: Lock Five Decisions with Client

### Project Manager Tasks (2–3 hours)

Get written sign-off on these five decisions:

```
[ ] D-1: VPS/Dedicated + cPanel/WHM?
    Client decision: [ ] YES  [ ] NO  [ ] DEFER
    Signed by: ________________  Date: __________

[ ] D-2: Database-per-company model (separate PostgreSQL DB)?
    Client decision: [ ] YES  [ ] NO  [ ] DEFER
    Signed by: ________________  Date: __________

[ ] D-11: cPanel tier (Pro for 5+ companies)?
    Client decision: [ ] Pro Tier  [ ] Alternative  [ ] DEFER
    Signed by: ________________  Date: __________

[ ] D-3: Company staff get cPanel access or app-only?
    Client decision: [ ] cPanel Access  [ ] App Only  [ ] DEFER
    Signed by: ________________  Date: __________

[ ] D-13: Store WHM passwords or one-time sessions only?
    Client decision: [ ] Store (risky)  [ ] Sessions (secure)  [ ] DEFER
    Signed by: ________________  Date: __________

All decisions locked in? [ ] YES → Proceed to SSL setup
Any decisions deferred? [ ] YES → Schedule client call, update timeline
```

**Gate:** Do NOT proceed to SSL setup until all 5 are locked in.

---

## Tuesday–Wednesday: Deploy SSL/HTTPS

### DevOps Tasks (4–5 hours)

```
[ ] Register all five domains
    admin.yourdomain.com
    company1.yourdomain.com
    company2.yourdomain.com
    company3.yourdomain.com
    company4.yourdomain.com
    Check: All 5 in DNS, all pointing to your server IP

[ ] Update domain references in scripts
    Edit: infrastructure/ssl/generate-certs.sh
    Edit: infrastructure/nginx/production.conf
    Search/replace: yourdomain.com → YOUR_ACTUAL_DOMAIN.com
    Check: No "yourdomain.com" references remain

[ ] Run Let's Encrypt provisioning
    Command: chmod +x infrastructure/ssl/generate-certs.sh
    Command: ./infrastructure/ssl/generate-certs.sh
    Check: Creates /etc/letsencrypt/live/admin.yourdomain.com/

[ ] Verify certificate files exist
    Command: ls -la /etc/letsencrypt/live/admin.yourdomain.com/
    Check: fullchain.pem and privkey.pem present

[ ] Deploy Nginx configuration
    Command: sudo cp infrastructure/nginx/production.conf /etc/nginx/sites-available/loan-platform
    Command: sudo ln -s /etc/nginx/sites-available/loan-platform /etc/nginx/sites-enabled/
    Command: sudo sed -i 's/yourdomain.com/YOUR_DOMAIN.com/g' /etc/nginx/sites-enabled/loan-platform

[ ] Test Nginx configuration
    Command: sudo nginx -t
    Check: Returns "syntax is ok" and "test is successful"

[ ] Start Nginx
    Command: sudo systemctl restart nginx
    Command: sudo systemctl enable nginx
    Check: sudo systemctl status nginx shows "active (running)"

[ ] Test all five domains respond with HTTPS
    Command: curl -I https://admin.yourdomain.com
    Check: Returns "200 OK" and shows SSL certificate
    
    Repeat for:
    [ ] https://company1.yourdomain.com
    [ ] https://company2.yourdomain.com
    [ ] https://company3.yourdomain.com
    [ ] https://company4.yourdomain.com

[ ] Verify SSL certificate grade
    Go to: https://www.ssllabs.com/ssltest/?d=admin.yourdomain.com
    Check: Grade is A or A+

[ ] Test auto-renewal
    Command: sudo certbot renew --dry-run
    Check: Returns "renew_before_expiry" (not an error)

[ ] Enable certbot auto-renewal timer
    Command: sudo systemctl enable certbot.timer
    Command: sudo systemctl start certbot.timer
    Check: sudo systemctl status certbot.timer shows "active"
```

**Verify:** Entire team can access https://admin.yourdomain.com from their laptops (should show DNS resolution error or cert warning, but no connection refused).

---

## Thursday: Database Isolation Test

### DevOps Tasks (2–3 hours)

This is the **critical test** that proves isolation works before any production data goes in.

```
[ ] Create test company databases
    Command: sudo -u postgres psql <<EOF
      CREATE DATABASE test_co1_db;
      CREATE DATABASE test_co2_db;
      EOF
    Check: No errors

[ ] Create test database users
    Command: sudo -u postgres psql <<EOF
      CREATE USER test_co1_user PASSWORD 'password_123_change_later';
      CREATE USER test_co2_user PASSWORD 'password_456_change_later';
      EOF
    Check: No errors

[ ] Grant privileges to Company 1 user (only Company 1 DB)
    Command: sudo -u postgres psql <<EOF
      GRANT ALL PRIVILEGES ON DATABASE test_co1_db TO test_co1_user;
      EOF
    Check: No errors

[ ] Grant privileges to Company 2 user (only Company 2 DB)
    Command: sudo -u postgres psql <<EOF
      GRANT ALL PRIVILEGES ON DATABASE test_co2_db TO test_co2_user;
      EOF
    Check: No errors

[ ] Test Company 1 user CAN access Company 1 DB
    Command: psql -U test_co1_user -d test_co1_db -c "SELECT 1;"
    Check: Returns "1" — SUCCESS

[ ] Test Company 1 user CANNOT access Company 2 DB
    Command: psql -U test_co1_user -d test_co2_db -c "SELECT 1;"
    Check: Returns error "FATAL: permission denied" — SUCCESS (isolation works!)

[ ] Test Company 2 user CANNOT access Company 1 DB
    Command: psql -U test_co2_user -d test_co1_db -c "SELECT 1;"
    Check: Returns error "FATAL: permission denied" — SUCCESS (isolation works!)

[ ] Create a test table in Company 1 DB
    Command: sudo -u postgres psql -d test_co1_db <<EOF
      CREATE TABLE co1_data (id INT, company_secret TEXT);
      INSERT INTO co1_data VALUES (1, 'COMPANY_1_SECRET_DATA');
      EOF
    Check: No errors

[ ] Verify Company 1 user CAN read their own data
    Command: psql -U test_co1_user -d test_co1_db -c "SELECT * FROM co1_data;"
    Check: Returns the secret data

[ ] Verify Company 2 user CANNOT read Company 1 data (permission denied at DB level)
    Command: psql -U test_co2_user -d test_co1_db -c "SELECT * FROM co1_data;"
    Check: Returns error "FATAL: permission denied" — ISOLATION VERIFIED ✓

[ ] Document isolation test results
    Save to: infrastructure/tests/isolation-baseline.txt
    Content:
      - Date: ________
      - Tester: ________
      - Result: ALL TESTS PASSED ✓
      - Isolation confirmed at database level: YES ✓
```

**GATE:** If any test fails, **DO NOT PROCEED**. Fix the database configuration and re-test.

---

## Friday: Prepare for Manual Company 1 Provisioning

### Full-Stack Engineer Tasks (2–3 hours)

Get everything ready so Monday we can provision Company 1 from scratch:

```
[ ] Review manual provisioning steps in IMPLEMENTATION_ROADMAP.md
    Section: "Step 2.1: Provision Company 1 Manually"

[ ] Create environment file template
    Command: cp company-api/.env.example company-api/.env.company1
    Edit values:
      [ ] PORT=5001
      [ ] COMPANY_ID=company_1
      [ ] COMPANY_NAME=Company One
      [ ] DATABASE_URL=postgres://co1_user:SECURE_PASSWORD@localhost:5432/co1_db
      [ ] JWT_SECRET=<generate 64-char random string>
      [ ] CONTROL_API_URL=https://admin.yourdomain.com

[ ] Create database and user (ready for Monday)
    Prepare script: infrastructure/provision-co1/create-database.sh
    Content:
      #!/bin/bash
      sudo -u postgres psql <<EOF
      CREATE DATABASE co1_db;
      CREATE USER co1_user PASSWORD 'SECURE_PASSWORD_HERE';
      GRANT ALL PRIVILEGES ON DATABASE co1_db TO co1_user;
      EOF

[ ] Test that npm run dev:co1 command exists
    Command: grep "dev:co1" company-api/package.json
    Check: Should show the npm script

[ ] Verify Tailwind CSS is configured for company-web
    Command: grep "tailwindcss" company-web/package.json
    Check: Should show tailwindcss as a dependency

[ ] Verify Tailwind config exists
    Command: ls -la company-web/tailwind.config.js
    Check: File exists

[ ] Build company-web frontend (ensure no errors)
    Command: cd company-web && npm install && npm run build
    Check: dist/ folder created with no errors

[ ] Document provisioning checklist
    File: WEEK1_CHECKLIST.md (this file)
    Add checklist for Monday (see below)
```

---

## Next Week (Monday): Manual Company 1 Provisioning

```
[ ] Create Company 1 database and user (run prepared script)
[ ] Deploy Company 1 API and start on port 5001
[ ] Build and deploy Company 1 web frontend
[ ] Test: Customer login works (customer1@company1.com)
[ ] Test: Staff login works (staff@company1.com)
[ ] Test: Dashboard displays without errors
[ ] Test: Can create a new loan application
[ ] Run isolation tests CT-01 to CT-17 (all should pass)
```

---

## Week 1 Success Criteria

By end of Friday, you should have:

| Item | Status |
|---|---|
| ✓ Server infrastructure verified (WHM, PostgreSQL, ports open) | [ ] |
| ✓ Five decisions locked in with client | [ ] |
| ✓ HTTPS deployed for all five domains (SSL A+ grade) | [ ] |
| ✓ Database isolation tested and verified working | [ ] |
| ✓ Nginx reverse proxy running and responding | [ ] |
| ✓ Team trained on provisioning process | [ ] |
| ✓ Ready to provision Company 1 on Monday | [ ] |

**All items checked?** → **Week 2 is GO**

---

## If You Get Blocked

**Problem:** SSH key-only access broke
**Solution:** Contact hosting provider, request reset, set it up again

**Problem:** DNS not propagating
**Solution:** Check registrar settings, wait 24 hours, or use different registrar

**Problem:** Let's Encrypt certificate failed
**Solution:** Check certbot logs: `sudo tail -f /var/log/letsencrypt/letsencrypt.log`

**Problem:** PostgreSQL permission denied
**Solution:** Check user grants: `sudo -u postgres psql -c "SELECT * FROM pg_user;"`

**Problem:** Client not signing off on decisions
**Solution:** Schedule emergency call, clarify trade-offs, escalate if needed

---

## Team Sign-Off

```
By signing below, I confirm my tasks for Week 1 are:

DevOps:       _________________  Date: __________
Backend:      _________________  Date: __________
Frontend:     _________________  Date: __________
PM:           _________________  Date: __________
Tech Lead:    _________________  Date: __________
```

