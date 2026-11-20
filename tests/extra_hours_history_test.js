const http = require('http');
const assert = require('assert');

// Standalone Native Node.js Verification Test for Requirement 95
// Tests view status and decision history of extra-hours requests across Student, Advisor, and Coordinator
const PORT = process.env.PORT || 5000;
const HOST = 'localhost';

function request(path, method, body, token) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const options = {
      hostname: HOST,
      port: PORT,
      path: path,
      method: method,
      headers: headers
    };

    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        let parsed = null;
        try {
          parsed = JSON.parse(buffer.toString('utf-8'));
        } catch (e) {
          parsed = { raw: buffer.toString('utf-8') };
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: parsed
        });
      });
    });

    req.on('error', (err) => reject(err));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  console.log('Starting Verification Tests for Requirement 95 (Extra-Hours Status & Decision History)...\n');

  try {
    // 1. Authenticate as Advising Student (Ahmed Ali)
    console.log('Step 1: Authenticating as Advising Student (ahmed.ali@student.guc.edu.eg)...');
    const studentLogin = await request('/api/auth/login', 'POST', {
      email: 'ahmed.ali@student.guc.edu.eg',
      password: 'Password123!'
    });
    assert.strictEqual(studentLogin.status, 200, `Student login failed: ${JSON.stringify(studentLogin.body)}`);
    const studentToken = studentLogin.body.data?.token || studentLogin.body.token;
    assert.ok(studentToken, 'Student token not received');
    console.log('✓ Student authenticated successfully.\n');

    // 2. Fetch student requests to get target ID
    console.log('Step 2: Fetching student requests to obtain target request ID...');
    const myReqsRes = await request('/api/extra-hours/my', 'GET', null, studentToken);
    assert.strictEqual(myReqsRes.status, 200, 'Failed to fetch student requests');
    const myReqs = Array.isArray(myReqsRes.body.data) ? myReqsRes.body.data : [];
    assert.ok(myReqs.length > 0, 'No extra-hours requests found for student');
    const targetRequest = myReqs[0];
    const requestId = targetRequest._id;
    console.log(`✓ Found target request ID: ${requestId} (Status: ${targetRequest.status}, Settlement: ${targetRequest.settlementStatus})\n`);

    // 3. Call GET /api/extra-hours/:id/history as Student
    console.log('Step 3: Calling GET /api/extra-hours/:id/history as Advising Student...');
    const historyRes = await request(`/api/extra-hours/${requestId}/history`, 'GET', null, studentToken);
    assert.strictEqual(historyRes.status, 200, `Expected 200 OK, got ${historyRes.status}: ${JSON.stringify(historyRes.body)}`);
    assert.strictEqual(historyRes.body.success, true, 'Expected success: true');

    const historyData = historyRes.body.data;
    assert.ok(historyData, 'History data payload missing');
    assert.ok(historyData.request, 'History request object missing');

    // 4. Validate Coordinator Decision
    console.log('Step 4: Validating coordinatorDecision structure...');
    assert.ok(historyData.coordinatorDecision, 'coordinatorDecision missing');
    assert.ok(['APPROVED', 'REJECTED', 'PENDING'].includes(historyData.coordinatorDecision.decision),
      `Unexpected coordinator decision: ${historyData.coordinatorDecision.decision}`);
    assert.ok(typeof historyData.coordinatorDecision.responseNote === 'string', 'coordinatorResponseNote should be a string');
    console.log(`✓ Coordinator Decision verified: ${historyData.coordinatorDecision.decision} ("${historyData.coordinatorDecision.responseNote}")\n`);

    // 5. Validate currentStatus against Requirement 95 status spectrum
    console.log('Step 5: Validating currentStatus against Requirement 95 status spectrum...');
    const validStatuses = [
      'Awaiting Payment Choice',
      'Paid',
      'Deferred to Next Installment',
      'Failed',
      'Cancelled',
      'Refunded',
      'Pending Review',
      'Rejected'
    ];
    assert.ok(validStatuses.includes(historyData.currentStatus),
      `Invalid currentStatus: "${historyData.currentStatus}". Must be one of: ${validStatuses.join(', ')}`);
    console.log(`✓ Current Status verified: "${historyData.currentStatus}"\n`);

    // 6. Validate Chronological Timeline
    console.log('Step 6: Validating chronological timeline events...');
    assert.ok(Array.isArray(historyData.timeline), 'timeline should be an array');
    assert.ok(historyData.timeline.length >= 2, 'Timeline should contain at least submission and review milestones');

    historyData.timeline.forEach((event, i) => {
      assert.ok(event.action, `Event ${i} missing action`);
      assert.ok(event.title || event.status, `Event ${i} missing title/status`);
      assert.ok(event.timestamp, `Event ${i} missing timestamp`);
      assert.ok(event.actor, `Event ${i} missing actor`);
      assert.ok(event.note, `Event ${i} missing note`);
    });
    console.log(`✓ Timeline verified: ${historyData.timeline.length} chronological milestones.\n`);

    // 7. Authenticate as Academic Advisor (Mina Abdelmassih) and verify access
    console.log('Step 7: Authenticating as Academic Advisor (mina.abdelmassih@guc.edu.eg)...');
    const advisorLogin = await request('/api/auth/login', 'POST', {
      email: 'mina.abdelmassih@guc.edu.eg',
      password: 'Password123!'
    });
    if (advisorLogin.status === 200) {
      const advisorToken = advisorLogin.body.data?.token || advisorLogin.body.token;
      const advHistoryRes = await request(`/api/extra-hours/${requestId}/history`, 'GET', null, advisorToken);
      assert.strictEqual(advHistoryRes.status, 200, 'Advisor should have access to request history');
      assert.strictEqual(advHistoryRes.body.success, true);
      console.log('✓ Academic Advisor verified access to advisee request history.\n');
    } else {
      console.log('Note: Advisor login skipped (seed dependent).\n');
    }

    // 8. Authenticate as Academic Coordinator and verify access
    console.log('Step 8: Authenticating as Academic Coordinator (coordinator@guc.edu.eg)...');
    const coordLogin = await request('/api/auth/login', 'POST', {
      email: 'coordinator@guc.edu.eg',
      password: 'Password123!'
    });
    if (coordLogin.status === 200) {
      const coordToken = coordLogin.body.data?.token || coordLogin.body.token;
      const coordHistoryRes = await request(`/api/extra-hours/${requestId}/history`, 'GET', null, coordToken);
      assert.strictEqual(coordHistoryRes.status, 200, 'Coordinator should have access to request history');
      assert.strictEqual(coordHistoryRes.body.success, true);
      console.log('✓ Academic Coordinator verified universal access to request history.\n');
    } else {
      console.log('Note: Coordinator login skipped (seed dependent).\n');
    }

    // 9. Security Authorization Check: Another Student Forbidden
    console.log('Step 9: Testing security authorization (Student B trying to access Student A history)...');
    const otherStudentLogin = await request('/api/auth/login', 'POST', {
      email: 'mariam.khalil@student.guc.edu.eg',
      password: 'Password123!'
    });
    if (otherStudentLogin.status === 200) {
      const otherToken = otherStudentLogin.body.data?.token || otherStudentLogin.body.token;
      const forbiddenRes = await request(`/api/extra-hours/${requestId}/history`, 'GET', null, otherToken);
      assert.strictEqual(forbiddenRes.status, 403, `Expected 403 Forbidden for unauthorized student, got ${forbiddenRes.status}`);
      console.log('✓ Security check passed: Unauthorized student correctly blocked with 403 Forbidden.\n');
    } else {
      console.log('Note: Student B login skipped.\n');
    }

    console.log('All Requirement 95 Verification Tests Passed Successfully!');
  } catch (err) {
    console.error('Test failed:', err);
    throw err;
  }
}

module.exports = { run };

if (require.main === module) {
  run().catch(() => process.exit(1));
}
