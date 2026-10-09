const http = require('http');
const assert = require('assert');

const PORT = 5000;
const HOST = 'localhost';

async function request(path, method, body, token = null) {
  return new Promise((resolve, reject) => {
    const headers = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const options = {
      hostname: HOST,
      port: PORT,
      path: path,
      method: method,
      headers: headers,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          body: data ? JSON.parse(data) : {},
        });
      });
    });

    req.on('error', (err) => reject(err));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🚀 Starting Requirement 4 (Profile) Tests...\n');

  // NOTE: This test requires tokens. In a real CI environment,
  // you would pipe the output of the seed script into here.
  // For manual testing, replace these placeholders with the tokens from seed_profiles.js.
  const STUDENT_TOKEN = process.env.STUDENT_TOKEN;
  const ADVISOR_TOKEN = process.env.ADVISOR_TOKEN;

  if (!STUDENT_TOKEN || !ADVISOR_TOKEN) {
    console.error('❌ Error: STUDENT_TOKEN and ADVISOR_TOKEN environment variables are required.');
    console.log('Please run: node tests/helping-scripts/seed_profiles.js and export the tokens.');
    process.exit(1);
  }

  try {
    // Test 1: Student Profile (Extended Fields)
    console.log('Test 1: Fetching Student Profile...');
    const res1 = await request('/api/profile/me', 'GET', null, STUDENT_TOKEN);
    console.log('token =', STUDENT_TOKEN);
    assert.strictEqual(res1.status, 200, 'Should return 200 for valid student token');

    const studentProfile = res1.body.data.user;
    assert.strictEqual(studentProfile.role, 'student', 'Role should be lowercase student');
    assert.strictEqual(studentProfile.studentId, '61-13007', 'Student ID should match seed data');
    assert.strictEqual(studentProfile.major, 'CS', 'Major should match seed data');
    console.log('✅ Passed');

    // Test 2: Advisor Profile (Base Fields only)
    console.log('Test 2: Fetching Advisor Profile...');
    const res2 = await request('/api/profile/me', 'GET', null, ADVISOR_TOKEN);
    console.log('token =', ADVISOR_TOKEN);
    assert.strictEqual(res2.status, 200, 'Should return 200 for valid advisor token');

    const advisorProfile = res2.body.data.user;
    assert.strictEqual(advisorProfile.role, 'advisor', 'Role should be lowercase advisor');
    assert.strictEqual(advisorProfile.name, 'Mina Abdelmassih', 'Name should match seed data');
    assert.strictEqual(advisorProfile.studentId, undefined, 'Advisor should NOT have studentId');
    assert.strictEqual(advisorProfile.major, undefined, 'Advisor should NOT have major');
    console.log('✅ Passed');

    // Test 3: Unauthorized Access
    console.log('Test 3: Fetching profile without token...');
    const res3 = await request('/api/profile/me', 'GET');
    assert.strictEqual(res3.status, 401, 'Should return 401 for missing token');
    console.log('✅ Passed');

    console.log('\n✨ All Requirement 4 profile tests passed successfully!');

  } catch (error) {
    console.error('\n❌ Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

runTests();
