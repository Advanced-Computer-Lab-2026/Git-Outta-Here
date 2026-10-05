const http = require('http');
const assert = require('assert');

const PORT = 4000;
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
  console.log('🚀 Starting Requirement 3 (Logout) Tests...\n');

  try {
    // Test 1: Logout without token (Should be rejected by auth middleware)
    console.log('Test 1: Logout without authentication token...');
    const res1 = await request('/api/auth/logout', 'POST');
    assert.strictEqual(res1.status, 401, 'Should return 401 Unauthorized if no token is provided');
    console.log('✅ Passed');

    // Test 2: Logout with a fake token (Should be rejected)
    console.log('Test 2: Logout with invalid token...');
    const res2 = await request('/api/auth/logout', 'POST', {}, 'invalid-token-123');
    assert.strictEqual(res2.status, 401, 'Should return 401 Unauthorized for invalid tokens');
    console.log('✅ Passed');

    console.log('\n✨ All Requirement 3 backend tests passed successfully!');
    console.log('Note: Valid logout tests require a real JWT token from a successful login.');

  } catch (error) {
    console.error('\n❌ Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

runTests();
