/**
 * Runs DB migrations for all four companies in sequence.
 * Usage: node migrate-all.js
 */
const { execSync } = require('child_process');
const path = require('path');

const envFiles = [
  '.env.company1',
  '.env.company2',
  '.env.company3',
  '.env.company4',
];

for (const envFile of envFiles) {
  console.log(`\n--- Migrating with ${envFile} ---`);
  try {
    execSync(`node -e "require('dotenv').config({path:'${envFile}'}); require('./src/db/migrate')"`, {
      stdio: 'inherit',
      cwd: path.join(__dirname)
    });
  } catch (e) {
    console.error(`Failed for ${envFile}:`, e.message);
    process.exit(1);
  }
}

console.log('\n✓ All company migrations complete.');
