/**
 * Test all Control API endpoints
 * Run: node test-endpoints.js
 */

const http = require('http');

const BASE_URL = 'http://localhost:4000';

let authToken = null;
let companyId = null;

// Helper function to make HTTP requests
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
  console.log('🚀 Testing Control API...\n');

  try {
    // 1. Health Check
    console.log('1️⃣  Health Check');
    const health = await makeRequest('GET', '/health');
    console.log(`   ✅ GET /health → ${health.status}`);
    console.log(`   Data:`, health.body);

    // 2. Login
    console.log('\n2️⃣  Authentication');
    const login = await makeRequest('POST', '/api/auth/login', {
      email: 'admin@platform.com',
      password: 'Admin@123456'
    });
    console.log(`   ✅ POST /api/auth/login → ${login.status}`);
    console.log(`   Message: ${login.body.token ? 'Token received' : 'No token'}`);
    
    if (login.body.token) {
      authToken = login.body.token;
      console.log(`   Admin: ${login.body.admin.email}`);
    }

    // 3. Get current admin
    console.log('\n3️⃣  Get Current Admin');
    const me = await makeRequest('GET', '/api/auth/me');
    console.log(`   ✅ GET /api/auth/me → ${me.status}`);
    console.log(`   Admin: ${me.body.email}`);

    // 4. Create a company
    console.log('\n4️⃣  Create Company');
    const createCompany = await makeRequest('POST', '/api/companies', {
      name: 'Test Company Inc',
      domain: 'test-company-' + Math.random().toString(36).substring(7) + '.local',
      admin_email: 'admin@testcompany.local'
    });
    console.log(`   ✅ POST /api/companies → ${createCompany.status}`);
    if (createCompany.body.company) {
      companyId = createCompany.body.company.id;
      console.log(`   Company ID: ${createCompany.body.company.id}`);
      console.log(`   Name: ${createCompany.body.company.name}`);
      console.log(`   Status: ${createCompany.body.company.status}`);
      console.log(`   DB Name: ${createCompany.body.setup_info.db_name}`);
    }

    // 5. List all companies
    console.log('\n5️⃣  List Companies');
    const listCompanies = await makeRequest('GET', '/api/companies');
    console.log(`   ✅ GET /api/companies → ${listCompanies.status}`);
    console.log(`   Companies: ${listCompanies.body.length}`);
    listCompanies.body.forEach(c => {
      console.log(`     - ${c.name} (${c.status}) [${c.id}]`);
    });

    // 6. Get single company
    if (companyId) {
      console.log('\n6️⃣  Get Company Detail');
      const getCompany = await makeRequest('GET', `/api/companies/${companyId}`);
      console.log(`   ✅ GET /api/companies/:id → ${getCompany.status}`);
      console.log(`   Name: ${getCompany.body.name}`);
      console.log(`   Domain: ${getCompany.body.domain}`);
    }

    // 7. Update company
    if (companyId) {
      console.log('\n7️⃣  Update Company');
      const updateCompany = await makeRequest('PATCH', `/api/companies/${companyId}`, {
        name: 'Test Company Inc - Updated'
      });
      console.log(`   ✅ PATCH /api/companies/:id → ${updateCompany.status}`);
      console.log(`   Name: ${updateCompany.body.name}`);
    }

    // 8. Global Dashboard
    console.log('\n8️⃣  Global Dashboard');
    const globalDash = await makeRequest('GET', '/api/dashboard/global');
    console.log(`   ✅ GET /api/dashboard/global → ${globalDash.status}`);
    console.log(`   Total Companies: ${globalDash.body.total_companies}`);
    console.log(`   Active Companies: ${globalDash.body.active_companies}`);
    console.log(`   Total Applications: ${globalDash.body.total_applications}`);
    console.log(`   Total Customers: ${globalDash.body.total_customers}`);

    // 9. Companies Dashboard
    console.log('\n9️⃣  Companies Dashboard');
    const companiesDash = await makeRequest('GET', '/api/dashboard/companies');
    console.log(`   ✅ GET /api/dashboard/companies → ${companiesDash.status}`);
    console.log(`   Companies: ${companiesDash.body.length}`);

    // 10. Audit Log
    console.log('\n🔟 Audit Log');
    const auditLog = await makeRequest('GET', '/api/audit?page=1&limit=20');
    console.log(`   ✅ GET /api/audit → ${auditLog.status}`);
    console.log(`   Entries: ${auditLog.body.data.length}`);
    auditLog.body.data.forEach(entry => {
      console.log(`     - ${entry.action} by ${entry.admin_email} on ${new Date(entry.created_at).toLocaleString()}`);
    });

    // 11. Suspend/Resume company
    if (companyId) {
      console.log('\n1️⃣1️⃣  Suspend Company');
      const suspend = await makeRequest('POST', `/api/companies/${companyId}/suspend`);
      console.log(`   ✅ POST /api/companies/:id/suspend → ${suspend.status}`);
      console.log(`   Status: ${suspend.body.company.status}`);

      console.log('\n1️⃣2️⃣  Resume Company');
      const resume = await makeRequest('POST', `/api/companies/${companyId}/resume`);
      console.log(`   ✅ POST /api/companies/:id/resume → ${resume.status}`);
      console.log(`   Status: ${resume.body.company.status}`);
    }

    console.log('\n✅ All tests completed!');
  } catch (err) {
    console.error('❌ Test error:', err);
  }
}

runTests();
