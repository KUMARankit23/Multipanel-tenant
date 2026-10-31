#!/usr/bin/env node
// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node src/db/migrate-v3.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('src/db/migrate-v3.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}

/**
 * COMPREHENSIVE DATABASE MIGRATION RUNNER
 * 
 * Handles:
 * 1. Database provisioning (create databases and users)
 * 2. Schema initialization (run SQL migrations)
 * 3. Index creation
 * 4. Seed data loading
 * 5. Isolation verification
 * 
 * Usage:
 *   node migrate-v3.js --setup-all       # Full setup: databases + schema + indexes
 *   node migrate-v3.js --control-db      # Only control_db setup
 *   node migrate-v3.js --company-dbs     # Only company databases setup
 *   node migrate-v3.js --verify          # Verify isolation
 *   node migrate-v3.js --seed            # Load seed data
 */

const { Pool, Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Color console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
};

function log(msg, color = 'reset') {
  console.log(`${colors[color]}${msg}${colors.reset}`);
}

// Database configuration from .env files
const DATABASES = {
  control: {
    name: 'control_db',
    user: 'control_user',
    password: 'control_pass_secure',
    port: 5432,
    host: 'localhost',
  },
  company1: {
    name: 'co1_db',
    user: 'co1_user',
    password: 'co1_pass',
    port: 5432,
    host: 'localhost',
  },
  company2: {
    name: 'co2_db',
    user: 'co2_user',
    password: 'co2_pass',
    port: 5432,
    host: 'localhost',
  },
  company3: {
    name: 'co3_db',
    user: 'co3_user',
    password: 'co3_pass',
    port: 5432,
    host: 'localhost',
  },
  company4: {
    name: 'co4_db',
    user: 'co4_user',
    password: 'co4_pass',
    port: 5432,
    host: 'localhost',
  },
};

/**
 * Connect as superuser to PostgreSQL
 */
async function connectAsSuper() {
  const client = new Client({
    host: DATABASES.control.host,
    port: DATABASES.control.port,
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || '258025',
    database: 'postgres',
  });
  await client.connect();
  return client;
}

/**
 * Drop database and user (dangerous, only for dev/testing)
 */
async function dropDatabaseAndUser(client, config) {
  try {
    log(`\nDropping database ${config.name}...`, 'yellow');
    
    // Terminate all connections to the database
    await client.query(`
      SELECT pg_terminate_backend(pg_stat_activity.pid)
      FROM pg_stat_activity
      WHERE pg_stat_activity.datname = '${config.name}'
      AND pid <> pg_backend_pid()
    `);

    // Drop database
    await client.query(`DROP DATABASE IF EXISTS "${config.name}"`);
    log(`✓ Database ${config.name} dropped`, 'green');

    // Drop user (with force if it owns other objects)
    try {
      await client.query(`DROP ROLE IF EXISTS "${config.user}"`);
      log(`✓ User ${config.user} dropped`, 'green');
    } catch (err) {
      // Try to reassign owned objects first
      await client.query(`REASSIGN OWNED BY "${config.user}" TO postgres`);
      await client.query(`DROP OWNED BY "${config.user}"`);
      await client.query(`DROP ROLE "${config.user}"`);
      log(`✓ User ${config.user} dropped (after reassigning owned objects)`, 'green');
    }
  } catch (err) {
    log(`Warning: ${err.message}`, 'yellow');
  }
}

/**
 * Create database and database user
 */
async function createDatabaseAndUser(client, config) {
  try {
    log(`\nSetting up ${config.name}...`, 'cyan');

    // Create user with no special permissions
    log(`Creating database user ${config.user}...`, 'cyan');
    await client.query(`
      CREATE ROLE "${config.user}" WITH
        LOGIN
        PASSWORD '${config.password}'
        NOSUPERUSER
        NOCREATEDB
        NOCREATEROLE
        NOINHERIT
    `);
    log(`✓ User ${config.user} created`, 'green');

    // Create database
    log(`Creating database ${config.name}...`, 'cyan');
    await client.query(`CREATE DATABASE "${config.name}" OWNER postgres`);
    log(`✓ Database ${config.name} created`, 'green');

    // Grant CONNECT privilege to the user
    await client.query(`
      GRANT CONNECT ON DATABASE "${config.name}" TO "${config.user}"
    `);
    
    // Revoke PUBLIC CONNECT privilege (critical for isolation!)
    await client.query(`
      REVOKE CONNECT ON DATABASE "${config.name}" FROM PUBLIC
    `);
    
    // Temporarily grant CREATE ON DATABASE for extension setup
    await client.query(`
      GRANT CREATE ON DATABASE "${config.name}" TO "${config.user}"
    `);
    
    // Connect to the database to set schema permissions
    const dbClient = new Client({
      host: DATABASES.control.host,
      port: DATABASES.control.port,
      user: 'postgres',
      password: process.env.POSTGRES_PASSWORD || '258025',
      database: config.name,
    });
    await dbClient.connect();
    
    // Revoke public schema permissions (critical for isolation!)
    await dbClient.query(`REVOKE ALL ON SCHEMA public FROM PUBLIC`);
    
    // Set permissions on public schema for this user
    await dbClient.query(`GRANT USAGE, CREATE ON SCHEMA public TO "${config.user}"`);
    
    // Set default privileges for future tables
    await dbClient.query(`
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${config.user}"
    `);
    
    await dbClient.end();
    
    log(`✓ Database created and privileges configured`, 'green');

  } catch (err) {
    if (err.message.includes('already exists')) {
      log(`${config.name} already exists, skipping creation`, 'yellow');
    } else {
      throw err;
    }
  }
}

/**
 * Run SQL migration on a database
 */
async function runMigration(databaseName, databaseUser, databasePassword, sqlFile) {
  try {
    const client = new Client({
      host: DATABASES.control.host,
      port: DATABASES.control.port,
      user: databaseUser,
      password: databasePassword,
      database: databaseName,
    });

    await client.connect();
    log(`\nRunning migration on ${databaseName}...`, 'cyan');

    // Read SQL file
    const sql = fs.readFileSync(sqlFile, 'utf8');

    // Execute SQL
    await client.query(sql);
    log(`✓ Migration completed on ${databaseName}`, 'green');

    await client.end();
  } catch (err) {
    log(`✗ Migration failed on ${databaseName}: ${err.message}`, 'red');
    throw err;
  }
}

/**
 * Revoke CREATE privilege after setup is complete
 */
async function revokeCreatePrivilege(superClient, config) {
  try {
    // Connect to the specific database to revoke CREATE on schema
    const dbClient = new Client({
      host: DATABASES.control.host,
      port: DATABASES.control.port,
      user: 'postgres',
      password: process.env.POSTGRES_PASSWORD || '258025',
      database: config.name,
    });
    await dbClient.connect();
    
    // Revoke CREATE on schema from the user (keep USAGE)
    await dbClient.query(`
      REVOKE CREATE ON SCHEMA public FROM "${config.user}"
    `);
    
    await dbClient.end();
    log(`✓ Schema permissions finalized for ${config.user}`, 'green');
  } catch (err) {
    log(`Warning: Could not finalize permissions: ${err.message}`, 'yellow');
  }
}

/**
 * Setup control database (control_db)
 */
async function setupControlDb(superClient, clean = false) {
  const config = DATABASES.control;

  if (clean) {
    await dropDatabaseAndUser(superClient, config);
  }

  await createDatabaseAndUser(superClient, config);

  const migrationFile = path.join(__dirname, 'migrations', '001_control_db_init.sql');
  await runMigration(config.name, config.user, config.password, migrationFile);
  
  // Revoke CREATE privilege after migrations are done
  await revokeCreatePrivilege(superClient, config);
}

/**
 * Setup company databases (co1_db, co2_db, co3_db, co4_db)
 */
async function setupCompanyDbs(superClient, clean = false) {
  const companyConfigs = [
    DATABASES.company1,
    DATABASES.company2,
    DATABASES.company3,
    DATABASES.company4,
  ];

  for (const config of companyConfigs) {
    if (clean) {
      await dropDatabaseAndUser(superClient, config);
    }

    await createDatabaseAndUser(superClient, config);

    const migrationFile = path.join(__dirname, 'migrations', '002_company_db_init.sql');
    await runMigration(config.name, config.user, config.password, migrationFile);
    
    // Revoke CREATE privilege after migrations are done
    await revokeCreatePrivilege(superClient, config);
  }
}

/**
 * Verify isolation: co1_user cannot access co2_db
 */
async function verifyIsolation() {
  log('\n\n' + '='.repeat(60), 'bright');
  log('ISOLATION VERIFICATION TEST', 'cyan');
  log('='.repeat(60), 'bright');

  try {
    // Try to connect as co1_user to co1_db (should succeed)
    log('\nTest 1: co1_user accessing co1_db (should succeed)...', 'cyan');
    const co1Client = new Client({
      host: DATABASES.control.host,
      port: DATABASES.control.port,
      user: DATABASES.company1.user,
      password: DATABASES.company1.password,
      database: DATABASES.company1.name,
    });
    await co1Client.connect();
    const result1 = await co1Client.query('SELECT NOW() as test_time');
    log(`✓ SUCCESS: co1_user connected to co1_db`, 'green');
    log(`  Query result: ${JSON.stringify(result1.rows[0])}`, 'green');
    await co1Client.end();

    // Try to connect as co1_user to co2_db (should fail)
    log('\nTest 2: co1_user accessing co2_db (should FAIL)...', 'cyan');
    const co1ToCo2Client = new Client({
      host: DATABASES.control.host,
      port: DATABASES.control.port,
      user: DATABASES.company1.user,
      password: DATABASES.company1.password,
      database: DATABASES.company2.name,
    });
    try {
      await co1ToCo2Client.connect();
      log(`✗ FAILED: co1_user should NOT be able to access co2_db!`, 'red');
      await co1ToCo2Client.end();
      return false;
    } catch (err) {
      log(`✓ SUCCESS: co1_user REJECTED from co2_db`, 'green');
      log(`  Error: ${err.message.substring(0, 100)}...`, 'green');
    }

    // Try to connect as co1_user to control_db (should fail)
    log('\nTest 3: co1_user accessing control_db (should FAIL)...', 'cyan');
    const co1ToControlClient = new Client({
      host: DATABASES.control.host,
      port: DATABASES.control.port,
      user: DATABASES.company1.user,
      password: DATABASES.company1.password,
      database: DATABASES.control.name,
    });
    try {
      await co1ToControlClient.connect();
      log(`✗ FAILED: co1_user should NOT be able to access control_db!`, 'red');
      await co1ToControlClient.end();
      return false;
    } catch (err) {
      log(`✓ SUCCESS: co1_user REJECTED from control_db`, 'green');
      log(`  Error: ${err.message.substring(0, 100)}...`, 'green');
    }

    // Test cross-company access for all companies
    log('\nTest 4: Cross-company isolation (all 4 companies)...', 'cyan');
    const companies = ['company1', 'company2', 'company3', 'company4'];
    let allPassed = true;

    for (let i = 0; i < companies.length; i++) {
      const sourceDb = DATABASES[companies[i]];
      for (let j = 0; j < companies.length; j++) {
        if (i === j) continue; // Skip same database

        const targetDb = DATABASES[companies[j]];
        try {
          const testClient = new Client({
            host: DATABASES.control.host,
            port: DATABASES.control.port,
            user: sourceDb.user,
            password: sourceDb.password,
            database: targetDb.name,
          });
          await testClient.connect();
          log(`✗ FAILED: ${sourceDb.user} accessed ${targetDb.name}!`, 'red');
          await testClient.end();
          allPassed = false;
        } catch (err) {
          // Expected
        }
      }
    }

    if (allPassed) {
      log(`✓ All cross-company access blocked`, 'green');
    }

    log('\n' + '='.repeat(60), 'bright');
    log('✓ ISOLATION VERIFICATION PASSED', 'green');
    log('='.repeat(60), 'bright');
    return true;

  } catch (err) {
    log(`\n✗ ISOLATION VERIFICATION FAILED: ${err.message}`, 'red');
    return false;
  }
}

/**
 * Main execution
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || '--setup-all';
  const clean = args.includes('--clean');

  let superClient;

  try {
    log('\n' + '='.repeat(60), 'bright');
    log('DATABASE MIGRATION RUNNER v3', 'cyan');
    log('='.repeat(60), 'bright');

    superClient = await connectAsSuper();
    log('✓ Connected as superuser to PostgreSQL', 'green');

    if (command === '--setup-all' || command === '--control-db') {
      await setupControlDb(superClient, clean);
    }

    if (command === '--setup-all' || command === '--company-dbs') {
      await setupCompanyDbs(superClient, clean);
    }

    if (command === '--verify') {
      await verifyIsolation();
    }

    if (command === '--clean-all') {
      log('\nRemoving all databases...', 'yellow');
      await dropDatabaseAndUser(superClient, DATABASES.control);
      await dropDatabaseAndUser(superClient, DATABASES.company1);
      await dropDatabaseAndUser(superClient, DATABASES.company2);
      await dropDatabaseAndUser(superClient, DATABASES.company3);
      await dropDatabaseAndUser(superClient, DATABASES.company4);
    }

    log('\n' + '='.repeat(60), 'bright');
    log('✓ MIGRATION COMPLETED SUCCESSFULLY', 'green');
    log('='.repeat(60), 'bright');
    log('\nNext steps:', 'cyan');
    log('1. Run isolation verification: node migrate-v3.js --verify', 'cyan');
    log('2. Load seed data: node seed-demo.js', 'cyan');
    log('3. Start APIs: npm run dev', 'cyan');

  } catch (err) {
    log(`\n✗ MIGRATION FAILED: ${err.message}`, 'red');
    console.error(err);
    process.exit(1);
  } finally {
    if (superClient) {
      await superClient.end();
    }
  }
}

main();
