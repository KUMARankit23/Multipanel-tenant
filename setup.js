/**
 * Full setup script — run once.
 * Creates control_db + all 4 company DBs, then runs all migrations + seeds Super Admin.
 *
 * Usage: node setup.js
 *
 * Set your PostgreSQL password in .env file: PG_PASS=yourpassword
 */
require('dotenv').config();
const { Client } = require('pg');
const { execSync } = require('child_process');
const path = require('path');
const bcrypt = require('bcryptjs');

const PG_HOST = process.env.PG_HOST || 'localhost';
const PG_PORT = parseInt(process.env.PG_PORT || '5432');
const PG_USER = process.env.PG_USER || 'postgres';
const PG_PASS = process.env.PG_PASS || 'password';

const CONTROL_DB = 'control_db';

const COMPANIES = [
  { db: 'co1_db', user: 'co1_user', pass: 'co1_pass' },
  { db: 'co2_db', user: 'co2_user', pass: 'co2_pass' },
  { db: 'co3_db', user: 'co3_user', pass: 'co3_pass' },
  { db: 'co4_db', user: 'co4_user', pass: 'co4_pass' },
];

async function createDB(client, dbName, owner) {
  try {
    await client.query(`CREATE DATABASE ${dbName} OWNER ${owner}`);
    console.log(`  ✓ Created database: ${dbName}`);
  } catch (e) {
    if (e.code === '42P04') console.log(`  → Database already exists: ${dbName}`);
    else throw e;
  }
}

async function createUser(client, user, pass) {
  try {
    await client.query(`CREATE USER ${user} WITH PASSWORD '${pass}'`);
    console.log(`  ✓ Created user: ${user}`);
  } catch (e) {
    if (e.code === '42710') console.log(`  → User already exists: ${user}`);
    else throw e;
  }
}

async function main() {
  // Step 1: Connect to postgres default DB as superuser
  const superClient = new Client({
    host: PG_HOST, port: PG_PORT,
    user: PG_USER, password: PG_PASS,
    database: 'postgres'
  });
  await superClient.connect();
  console.log('\n[1/4] Connected to PostgreSQL as superuser');

  // Step 2: Create control_db
  console.log('\n[2/4] Creating databases and users...');
  await createDB(superClient, CONTROL_DB, PG_USER);

  // Step 3: Create company DBs and users
  for (const c of COMPANIES) {
    await createUser(superClient, c.user, c.pass);
    await createDB(superClient, c.db, c.user);
    await superClient.query(`GRANT ALL PRIVILEGES ON DATABASE ${c.db} TO ${c.user}`);
  }
  await superClient.end();

  // Step 4: Run migrations
  console.log('\n[3/4] Running migrations...');

  // Control DB migration
  const controlEnv = {
    ...process.env,
    DATABASE_URL: `postgres://${PG_USER}:${PG_PASS}@${PG_HOST}:${PG_PORT}/${CONTROL_DB}`
  };
  execSync('node src/db/migrate.js', {
    cwd: path.join(__dirname, 'control-api'),
    env: controlEnv,
    stdio: 'inherit'
  });

  // Company DB migrations
  const envFiles = ['.env.company1', '.env.company2', '.env.company3', '.env.company4'];
  const dbUrls = [
    `postgres://co1_user:co1_pass@${PG_HOST}:${PG_PORT}/co1_db`,
    `postgres://co2_user:co2_pass@${PG_HOST}:${PG_PORT}/co2_db`,
    `postgres://co3_user:co3_pass@${PG_HOST}:${PG_PORT}/co3_db`,
    `postgres://co4_user:co4_pass@${PG_HOST}:${PG_PORT}/co4_db`,
  ];

  for (let i = 0; i < 4; i++) {
    const companyEnv = { ...process.env, DATABASE_URL: dbUrls[i], COMPANY_ID: `company_${i+1}` };
    execSync('node src/db/migrate.js', {
      cwd: path.join(__dirname, 'company-api'),
      env: companyEnv,
      stdio: 'inherit'
    });
  }

  // Step 5: Seed Super Admin
  console.log('\n[4/4] Seeding Super Admin...');
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: `postgres://${PG_USER}:${PG_PASS}@${PG_HOST}:${PG_PORT}/${CONTROL_DB}` });
  const existing = await pool.query('SELECT id FROM super_admins LIMIT 1');
  if (existing.rows.length === 0) {
    const hash = await bcrypt.hash('Admin@123456', 12);
    await pool.query(
      `INSERT INTO super_admins (email, password_hash, full_name) VALUES ($1, $2, $3)`,
      ['admin@platform.com', hash, 'Platform Admin']
    );
    console.log('  ✓ Super Admin created: admin@platform.com / Admin@123456');
  } else {
    console.log('  → Super Admin already exists');
  }
  await pool.end();

  console.log(`
╔══════════════════════════════════════════════════════════╗
║              SETUP COMPLETE — HOW TO RUN                 ║
╠══════════════════════════════════════════════════════════╣
║  Super Admin Portal  →  http://localhost:3000            ║
║  Company 1 Portal    →  http://localhost:3001            ║
║                                                          ║
║  Super Admin login:                                      ║
║    Email:    admin@platform.com                          ║
║    Password: Admin@123456                                ║
╚══════════════════════════════════════════════════════════╝
`);
}

main().catch(err => {
  console.error('\n✗ Setup failed:', err.message);
  console.error('\nMake sure PostgreSQL is running and PG_PASS is correct in setup.js');
  process.exit(1);
});
