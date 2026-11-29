#!/usr/bin/env node
// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/seed-comprehensive.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/seed-comprehensive.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}

/**
 * COMPREHENSIVE SEED DATA SCRIPT
 * 
 * Loads 100+ demo records per company database
 * 
 * Creates:
 * - 5 staff users per company (admin, managers, officers)
 * - 50+ customers per company
 * - 30+ loan applications per company (various statuses)
 * - 50+ documents (linked to applications)
 * - 100+ repayment schedules
 * - 100+ audit log entries
 * 
 * Usage:
 *   node seed-comprehensive.js --all      # Seed all 4 companies
 *   node seed-comprehensive.js --company1 # Seed only Co1
 */

const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
require('dotenv').config();

// Color console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
};

function log(msg, color = 'reset') {
  console.log(`${colors[color]}${msg}${colors.reset}`);
}

// Database configs
const COMPANIES = {
  company1: {
    name: 'co1_db',
    user: 'co1_user',
    password: 'co1_pass',
    port: 5432,
    host: 'localhost',
    companyId: 'company_1',
    companyName: 'Alpha Finance Ltd',
  },
  company2: {
    name: 'co2_db',
    user: 'co2_user',
    password: 'co2_pass',
    port: 5432,
    host: 'localhost',
    companyId: 'company_2',
    companyName: 'Beta Corp Technologies',
  },
  company3: {
    name: 'co3_db',
    user: 'co3_user',
    password: 'co3_pass',
    port: 5432,
    host: 'localhost',
    companyId: 'company_3',
    companyName: 'Gamma Industries',
  },
  company4: {
    name: 'co4_db',
    user: 'co4_user',
    password: 'co4_pass',
    port: 5432,
    host: 'localhost',
    companyId: 'company_4',
    companyName: 'Delta Global Solutions',
  },
};

const STATUSES = {
  applications: ['draft', 'submitted', 'pending_hr', 'under_review', 'approved', 'rejected'],
  users: ['active', 'inactive', 'suspended'],
  documents: ['pending', 'verified', 'rejected', 'admin_overridden'],
  payments: ['scheduled', 'queued', 'settled', 'failed', 'missed'],
};

const DOCUMENT_TYPES = ['gov_id', 'paystub', 'employment_letter', 'tax_return', 'bank_statement'];
const PURPOSES = ['Home Renovation', 'Medical Expenses', 'Vehicle Purchase', 'Debt Consolidation', 'Education', 'Wedding', 'Emergency Fund'];
const DEPARTMENTS = ['Engineering', 'Finance', 'HR', 'Sales', 'Operations', 'Marketing'];

/**
 * Generate random email
 */
function generateEmail(index, domain = 'example.com') {
  const firstNames = ['john', 'jane', 'michael', 'emily', 'david', 'sarah', 'robert', 'jessica'];
  const lastNames = ['smith', 'johnson', 'williams', 'brown', 'jones', 'garcia', 'miller', 'davis'];
  
  const first = firstNames[Math.floor(Math.random() * firstNames.length)];
  const last = lastNames[Math.floor(Math.random() * lastNames.length)];
  
  return `${first}.${last}${index}@${domain}`;
}

/**
 * Generate full name
 */
function generateName() {
  const firstNames = ['John', 'Jane', 'Michael', 'Emily', 'David', 'Sarah', 'Robert', 'Jessica', 'William', 'Amanda'];
  const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez'];
  
  const first = firstNames[Math.floor(Math.random() * firstNames.length)];
  const last = lastNames[Math.floor(Math.random() * lastNames.length)];
  
  return `${first} ${last}`;
}

/**
 * Generate random amount between min and max
 */
function randomAmount(min, max) {
  return (Math.random() * (max - min) + min).toFixed(2);
}

/**
 * Generate random integer
 */
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Hash password
 */
async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

/**
 * Seed company database
 */
async function seedCompanyDb(config) {
  const pool = new Pool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.name,
  });

  try {
    log(`\nSeeding ${config.name} (${config.companyName})...`, 'cyan');
    const client = await pool.connect();

    // Create staff users
    log('  Creating staff users...', 'cyan');
    const staffUsers = [];
    const staffEmails = [
      'admin@company.local',
      'manager1@company.local',
      'manager2@company.local',
      'officer1@company.local',
      'officer2@company.local',
    ];
    const staffRoles = ['company_admin', 'manager', 'manager', 'officer', 'officer'];

    for (let i = 0; i < staffEmails.length; i++) {
      const passwordHash = await hashPassword('Password@123456');
      const result = await client.query(`
        INSERT INTO users (company_id, email, password_hash, full_name, role, status, tenure_months, gross_monthly_salary)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
      `, [
        config.companyId,
        staffEmails[i],
        passwordHash,
        generateName(),
        staffRoles[i],
        'active',
        randomInt(12, 120),
        randomAmount(3000, 8000),
      ]);
      staffUsers.push(result.rows[0].id);
    }
    log(`  ✓ Created ${staffUsers.length} staff users`, 'green');

    // Create customers
    log('  Creating customers...', 'cyan');
    const customers = [];
    for (let i = 0; i < 55; i++) {
      const passwordHash = await hashPassword('Password@123456');
      const result = await client.query(`
        INSERT INTO users (company_id, email, password_hash, full_name, role, status, department, employee_id, tenure_months, gross_monthly_salary)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id
      `, [
        config.companyId,
        generateEmail(i, `${config.companyId}.local`),
        passwordHash,
        generateName(),
        'customer',
        STATUSES.users[Math.floor(Math.random() * STATUSES.users.length)],
        DEPARTMENTS[Math.floor(Math.random() * DEPARTMENTS.length)],
        `EMP${String(i).padStart(5, '0')}`,
        randomInt(12, 240),
        randomAmount(2500, 15000),
      ]);
      customers.push(result.rows[0].id);
    }
    log(`  ✓ Created ${customers.length} customers`, 'green');

    // Create loan applications
    log('  Creating loan applications...', 'cyan');
    const applications = [];
    for (let i = 0; i < 35; i++) {
      const customerId = customers[Math.floor(Math.random() * customers.length)];
      const status = STATUSES.applications[Math.floor(Math.random() * STATUSES.applications.length)];
      const requestedAmount = randomAmount(5000, 50000);
      const approvedAmount = status === 'approved' ? requestedAmount : (status === 'rejected' ? null : randomAmount(5000, requestedAmount));
      const interestRate = status === 'approved' ? randomAmount(0.5, 10) : null;
      const termMonths = status === 'approved' ? randomInt(6, 60) : null;

      const result = await client.query(`
        INSERT INTO loan_applications 
        (company_id, applicant_id, requested_amount, approved_amount, interest_rate, term_months, purpose, status, underwritten_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id
      `, [
        config.companyId,
        customerId,
        requestedAmount,
        approvedAmount,
        interestRate,
        termMonths,
        PURPOSES[Math.floor(Math.random() * PURPOSES.length)],
        status,
        status === 'approved' ? staffUsers[1] : null, // Some underwritten by manager
      ]);
      applications.push({ id: result.rows[0].id, customerId, status });
    }
    log(`  ✓ Created ${applications.length} loan applications`, 'green');

    // Create application status history
    log('  Creating application status history...', 'cyan');
    for (const app of applications) {
      for (let i = 0; i < randomInt(1, 4); i++) {
        const toStatus = STATUSES.applications[randomInt(0, STATUSES.applications.length - 1)];
        await client.query(`
          INSERT INTO application_status_history 
          (company_id, application_id, to_status, changed_by, changed_by_role)
          VALUES ($1, $2, $3, $4, $5)
        `, [
          config.companyId,
          app.id,
          toStatus,
          staffUsers[randomInt(0, staffUsers.length - 1)],
          'manager',
        ]);
      }
    }
    log(`  ✓ Created application status history`, 'green');

    // Create documents
    log('  Creating documents...', 'cyan');
    const documents = [];
    for (let i = 0; i < 60; i++) {
      const app = applications[Math.floor(Math.random() * applications.length)];
      const result = await client.query(`
        INSERT INTO documents 
        (company_id, application_id, user_id, document_type, file_path, file_name, mime_type, file_size_bytes, verification_status, verified_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id
      `, [
        config.companyId,
        app.id,
        app.customerId,
        DOCUMENT_TYPES[Math.floor(Math.random() * DOCUMENT_TYPES.length)],
        `/uploads/${config.companyId}/doc_${i}.pdf`,
        `document_${i}.pdf`,
        'application/pdf',
        randomInt(100000, 5000000),
        STATUSES.documents[Math.floor(Math.random() * STATUSES.documents.length)],
        Math.random() > 0.5 ? staffUsers[0] : null,
      ]);
      documents.push(result.rows[0].id);
    }
    log(`  ✓ Created ${documents.length} documents`, 'green');

    // Create repayment schedules
    log('  Creating repayment schedules...', 'cyan');
    let repaymentCount = 0;
    for (const app of applications) {
      if (app.status === 'approved') {
        for (let cycle = 1; cycle <= randomInt(6, 24); cycle++) {
          const date = new Date();
          date.setDate(date.getDate() + cycle * 14); // Bi-weekly
          
          await client.query(`
            INSERT INTO repayment_schedules 
            (company_id, application_id, cycle_number, scheduled_date, principal_amount, interest_amount, total_amount, payment_status, paid_amount)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `, [
            config.companyId,
            app.id,
            cycle,
            date.toISOString().split('T')[0],
            randomAmount(500, 2000),
            randomAmount(50, 200),
            randomAmount(550, 2200),
            STATUSES.payments[Math.floor(Math.random() * STATUSES.payments.length)],
            Math.random() > 0.5 ? randomAmount(500, 2200) : 0,
          ]);
          repaymentCount++;
        }
      }
    }
    log(`  ✓ Created ${repaymentCount} repayment schedules`, 'green');

    // Create audit log entries
    log('  Creating audit log entries...', 'cyan');
    const actions = ['create', 'update', 'approve', 'reject', 'verify_document', 'assign_underwriter'];
    const resourceTypes = ['application', 'document', 'user', 'repayment'];
    
    for (let i = 0; i < 120; i++) {
      await client.query(`
        INSERT INTO audit_logs 
        (company_id, actor_id, actor_role, action, resource_type, resource_id, ip_address)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [
        config.companyId,
        staffUsers[Math.floor(Math.random() * staffUsers.length)],
        'manager',
        actions[Math.floor(Math.random() * actions.length)],
        resourceTypes[Math.floor(Math.random() * resourceTypes.length)],
        applications[Math.floor(Math.random() * applications.length)].id,
        `192.168.1.${randomInt(1, 254)}`,
      ]);
    }
    log(`  ✓ Created 120 audit log entries`, 'green');

    await client.release();
    log(`✓ Successfully seeded ${config.name}`, 'green');

  } catch (err) {
    log(`✗ Error seeding ${config.name}: ${err.message}`, 'red');
    throw err;
  } finally {
    await pool.end();
  }
}

/**
 * Main execution
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || '--all';

  log('\n' + '='.repeat(60), 'reset');
  log('COMPREHENSIVE SEED DATA LOADER', 'cyan');
  log('='.repeat(60), 'reset');

  try {
    if (command === '--all') {
      for (const key in COMPANIES) {
        await seedCompanyDb(COMPANIES[key]);
      }
    } else if (command.startsWith('--company')) {
      const companyKey = command.replace('--', '');
      if (COMPANIES[companyKey]) {
        await seedCompanyDb(COMPANIES[companyKey]);
      } else {
        log(`Unknown company: ${companyKey}`, 'red');
        process.exit(1);
      }
    }

    log('\n' + '='.repeat(60), 'reset');
    log('✓ SEED DATA LOADED SUCCESSFULLY', 'green');
    log('='.repeat(60), 'reset');
    log('\nSummary per company:', 'cyan');
    log('  • 5 staff users', 'cyan');
    log('  • 55 customers', 'cyan');
    log('  • 35 loan applications', 'cyan');
    log('  • 60+ documents', 'cyan');
    log('  • 100+ repayment schedules', 'cyan');
    log('  • 120 audit log entries', 'cyan');
    log('  Total: 375+ records per company', 'cyan');

  } catch (err) {
    log(`\n✗ SEED FAILED: ${err.message}`, 'red');
    console.error(err);
    process.exit(1);
  }
}

main();
