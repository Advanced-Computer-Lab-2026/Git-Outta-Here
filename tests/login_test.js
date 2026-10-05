const http = require('http');
const assert = require('assert');

// Configuration: Adjust the port if your server runs on something else
const PORT = 4000;
const HOST = 'localhost';
const BASE_URL = `http://${HOST}:${PORT}`;

async function request(path, method, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: HOST,
      port: PORT,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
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
  console.log('🚀 Starting Login Functionality Tests...\n');

  try {
    // Test 1: Non-GUC Email
    console.log('Test 1: Login with non-GUC email...');
    const res1 = await request('/api/auth/login', 'POST', {
      email: 'test@gmail.com',
      password: 'password123'
    });
    assert.strictEqual(res1.status, 400, 'Should return 400 for non-GUC email');
    console.log('✅ Passed');

    // Test 2: Missing Password
    console.log('Test 2: Login with missing password...');
    const res2 = await request('/api/auth/login', 'POST', {
      email: 'student@student.guc.edu.eg',
      password: ''
    });
    assert.strictEqual(res2.status, 400, 'Should return 400 for empty password');
    console.log('✅ Passed');

    // Test 3: Invalid Credentials (Wrong Password)
    console.log('Test 3: Login with invalid password...');
    const res3 = await request('/api/auth/login', 'POST', {
      email: 'student@student.guc.edu.eg',
      password: 'wrongpassword'
    });
    assert.strictEqual(res3.status, 401, 'Should return 401 for invalid credentials');
    console.log('✅ Passed');

    // Test 4: Successful Login
    console.log('Test 4: Successful login...');
    const res4 = await request('/api/auth/login', 'POST', {
      email: 'ahmed.ali@student.guc.edu.eg',
      password: 'Password123!'
    });
    assert.strictEqual(res4.status, 200, 'Should return 200 for successful login');
    console.log('✅ Passed');

    console.log('\n✨ All basic validation tests passed successfully!');

  } catch (error) {
    console.error('\n❌ Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

runTests();
