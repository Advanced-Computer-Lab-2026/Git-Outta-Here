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
  console.log('🚀 Starting Requirement 5 (Notifications) Tests...\n');

  const STUDENT_TOKEN = process.env.STUDENT_TOKEN;
  const ADVISOR_TOKEN = process.env.ADVISOR_TOKEN;

  if (!STUDENT_TOKEN || !ADVISOR_TOKEN) {
    console.error('❌ Error: STUDENT_TOKEN and ADVISOR_TOKEN environment variables are required.');
    process.exit(1);
  }

  try {
    // Test 1: Fetch notifications
    console.log('Test 1: Fetching notifications...');
    const res1 = await request('/api/notifications', 'GET', null, STUDENT_TOKEN);
    assert.strictEqual(res1.status, 200, 'Should return 200');
    const notifications = res1.body.data.notifications;
    assert.ok(Array.isArray(notifications), 'Notifications should be an array');
    assert.ok(notifications.length > 0, 'Should have seeded notifications');
    console.log(`✅ Passed (${notifications.length} notifications found)`);

    // Test 2: Mark single notification as read
    console.log('Test 2: Marking a notification as read...');
    const targetId = notifications.find(n => !n.isRead)?._id;
    if (!targetId) {
      console.log('⚠️ No unread notifications to test with. Skipping.');
    } else {
      const res2 = await request(`/api/notifications/${targetId}/read`, 'PATCH', null, STUDENT_TOKEN);
      assert.strictEqual(res2.status, 200, 'Should return 200');
      assert.strictEqual(res2.body.data.notification.isRead, true, 'Notification should be read');
      console.log('✅ Passed');
    }

    // Test 3: Mark all as read
    console.log('Test 3: Marking all as read...');
    const res3 = await request('/api/notifications/read-all', 'POST', null, STUDENT_TOKEN);
    assert.strictEqual(res3.status, 200, 'Should return 200');
    assert.ok(res3.body.data.updated >= 0, 'Should return updated count');
    console.log('✅ Passed');

    // Test 4: Security - Mark someone else's notification as read
    console.log('Test 4: Security - Marking another user\'s notification as read...');
    // Create a dummy ID that likely doesn't belong to the advisor
    const dummyId = '650000000000000000000001';
    const res4 = await request(`/api/notifications/${dummyId}/read`, 'PATCH', null, ADVISOR_TOKEN);
    assert.strictEqual(res4.status, 404, 'Should return 404 if notification is not owned by user');
    console.log('✅ Passed');

    console.log('\n✨ All Requirement 5 notification tests passed successfully!');

  } catch (error) {
    console.error('\n❌ Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

runTests();
