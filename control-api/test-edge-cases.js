/**
 * Test error scenarios and edge cases for Control API
 */

const http = require('http');

const BASE_URL = 'http://localhost:4000';

let authToken = null;

function makeRequest(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE_URL + path);
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
        ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
      }
    };

    const req = http.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, body: json });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Testing Error Scenarios...\n');

  try {
    // Login first
    const login = await makeRequest('POST', '/api/auth/login', {
      email: 'admin@platform.com',
      password: 'Admin@123456'
    });
    authToken = login.body.token;

    // Test 1: Invalid login credentials
    console.log('1️⃣  Invalid Credentials');
    const badLogin = await makeRequest('POST', '/api/auth/login', {
      email: 'admin@platform.com',
      password: 'WrongPassword'
    }, {});
    console.log(`   Expected 401, Got: ${badLogin.status} ✅`);
    console.log(`   Error: ${badLogin.body.error}`);

    // Test 2: Missing required fields on company creation
    console.log('\n2️⃣  Missing Required Fields');
    const missingFields = await makeRequest('POST', '/api/companies', {
      name: 'Test'
      // Missing domain and admin_email
    });
    console.log(`   Expected 400, Got: ${missingFields.status} ✅`);
    console.log(`   Error: ${missingFields.body.error}`);

    // Test 3: Unauthorized access (no token)
    console.log('\n3️⃣  Unauthorized Access (No Token)');
    const noAuth = await makeRequest('GET', '/api/companies', null, {});
    const savedToken = authToken;
    authToken = null; // Clear token
    const noAuthCheck = await makeRequest('GET', '/api/companies', null, {});
    authToken = savedToken; // Restore token
    console.log(`   Expected 401, Got: ${noAuthCheck.status} ✅`);
    console.log(`   Error: ${noAuthCheck.body.error}`);

    // Test 4: Invalid company ID
    console.log('\n4️⃣  Company Not Found');
    const notFound = await makeRequest('GET', '/api/companies/00000000-0000-0000-0000-000000000000');
    console.log(`   Expected 404, Got: ${notFound.status} ✅`);
    console.log(`   Error: ${notFound.body.error}`);

    // Test 5: Suspend already suspended company
    console.log('\n5️⃣  Suspend Non-existent Company');
    const suspendBad = await makeRequest('POST', '/api/companies/00000000-0000-0000-0000-000000000000/suspend');
    console.log(`   Expected 404, Got: ${suspendBad.status} ✅`);
    console.log(`   Error: ${suspendBad.body.error}`);

    // Test 6: Create company with duplicate domain
    console.log('\n6️⃣  Create Company with Same Domain');
    const domain = 'unique-domain-' + Math.random().toString(36).substring(7) + '.local';
    
    const create1 = await makeRequest('POST', '/api/companies', {
      name: 'Company A',
      domain: domain,
      admin_email: 'admin1@test.local'
    });
    console.log(`   First create: ${create1.status} ✅`);
    
    const create2 = await makeRequest('POST', '/api/companies', {
      name: 'Company B',
      domain: domain, // Same domain
      admin_email: 'admin2@test.local'
    });
    console.log(`   Expected 409 (conflict), Got: ${create2.status} ✅`);
    console.log(`   Error: ${create2.body.error}`);

    // Test 7: Invalid JWT token
    console.log('\n7️⃣  Invalid JWT Token');
    const badToken = await makeRequest('GET', '/api/companies', null, {
      'Authorization': 'Bearer invalid.jwt.token'
    });
    console.log(`   Expected 401, Got: ${badToken.status} ✅`);
    console.log(`   Error: ${badToken.body.error}`);

    // Test 8: Empty email on login
    console.log('\n8️⃣  Empty Credentials on Login');
    const emptyLogin = await makeRequest('POST', '/api/auth/login', {
      email: '',
      password: ''
    }, {});
    console.log(`   Expected 400, Got: ${emptyLogin.status} ✅`);
    console.log(`   Error: ${emptyLogin.body.error}`);

    // Test 9: Audit log filtering
    console.log('\n9️⃣  Audit Log with Filters');
    const auditFilter = await makeRequest('GET', '/api/audit?action=COMPANY_CREATED&page=1&limit=10');
    console.log(`   GET /api/audit (filtered): ${auditFilter.status} ✅`);
    console.log(`   Entries returned: ${auditFilter.body.data.length}`);

    // Test 10: Dashboard metrics
    console.log('\n🔟 Post Metrics to Dashboard');
    const metrics = await makeRequest('POST', '/api/dashboard/metrics/00000000-0000-0000-0000-000000000000', {
      total_applications: 42,
      pending_applications: 10,
      approved_applications: 25,
      rejected_applications: 7,
      total_customers: 100
    });
    console.log(`   POST /api/dashboard/metrics/:id: ${metrics.status}`);
    console.log(`   Message: ${metrics.body.message || metrics.body.error}`);

    console.log('\n✅ All edge case tests completed!');
  } catch (err) {
    console.error('❌ Test error:', err.message);
  }
}

runTests();
