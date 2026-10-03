const http = require('http');
const assert = require('assert');

// Configuration: Adjust the port if your server runs on something else
const PORT = 5000;
const HOST = 'localhost';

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
  console.log('🚀 Starting Requirement 2 (Password Recovery) Tests...\n');

  try {
    // Test 1: Forgot Password - Non-GUC Email
    console.log('Test 1: Forgot password with non-GUC email...');
    const res1 = await request('/api/auth/forgot-password', 'POST', {
      email: 'attacker@gmail.com'
    });
    assert.strictEqual(res1.status, 400, 'Should return 400 for non-GUC email');
    console.log('✅ Passed');

    // Test 2: Forgot Password - Valid GUC Email (Security check)
    console.log('Test 2: Forgot password with GUC email (checking for anti-enumeration)...');
    const res2 = await request('/api/auth/forgot-password', 'POST', {
      email: 'student@student.guc.edu.eg'
    });
    // Should return 200 regardless of whether the user exists in the DB
    assert.strictEqual(res2.status, 200, 'Should return 200 to prevent email enumeration');
    console.log('✅ Passed');

    // Test 3: Reset Password - Invalid Token format
    console.log('Test 3: Reset password with invalid token format (not 6 digits)...');
    const res3 = await request('/api/auth/reset-password', 'POST', {
      email: 'student@student.guc.edu.eg',
      token: '1234', // too short
      newPassword: 'NewPassword123!'
    });
    assert.strictEqual(res3.status, 400, 'Should return 400 for invalid token format');
    console.log('✅ Passed');

    // Test 4: Reset Password - Password too short
    console.log('Test 4: Reset password with too short password...');
    const res4 = await request('/api/auth/reset-password', 'POST', {
      email: 'student@student.guc.edu.eg',
      token: '123456',
      newPassword: '123' // too short
    });
    assert.strictEqual(res4.status, 400, 'Should return 400 for password too short');
    console.log('✅ Passed');

    // Test 5: Reset Password - Expired/Wrong Token
    console.log('Test 5: Reset password with wrong token...');
    const res5 = await request('/api/auth/reset-password', 'POST', {
      email: 'student@student.guc.edu.eg',
      token: '000000', // unlikely to be valid
      newPassword: 'NewPassword123!'
    });
    assert.strictEqual(res5.status, 400, 'Should return 400 for invalid/expired token');
    console.log('✅ Passed');

    console.log('\n✨ All Requirement 2 validation tests passed successfully!');
    console.log('Note: End-to-end Reset Password tests require a real OTP from the email service.');

  } catch (error) {
    console.error('\n❌ Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

runTests();
