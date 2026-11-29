// Starts a company API from any env file:   npm run start:company -- .env.company_ab12cd34
// (the file must sit in the company-api folder; used for companies created by provisioning)
const path = require('path');
const fs = require('fs');

const arg = process.argv[2];
if (!arg || !/^\.env\.company[A-Za-z0-9_-]+$/.test(arg)) {
  console.error('Usage: npm run start:company -- .env.company_<key>');
  process.exit(1);
}
const file = path.join(__dirname, '..', arg);
if (!fs.existsSync(file)) {
  console.error(`${arg} not found in company-api/`);
  process.exit(1);
}
// override: the company's own env file must win over variables inherited from the launching shell
require('dotenv').config({ path: file, override: true });
require('./index');
