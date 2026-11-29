// LEGACY SCRIPT - guarded. It predates the two-role model (employee / corporate_hr), contains hard-coded
// development passwords and may delete or overwrite data. Use company-api/run-migrations.js for schema changes.
// To run it anyway on a throw-away development database: ALLOW_LEGACY_SCRIPTS=1 node migrate-all.js
if (process.env.ALLOW_LEGACY_SCRIPTS !== '1' || process.env.NODE_ENV === 'production') {
  console.error('migrate-all.js is a legacy development script and was not run. See the comment at the top of the file.');
  process.exit(1);
}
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
