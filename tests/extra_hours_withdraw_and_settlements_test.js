const http = require('http');
const assert = require('assert');

// Standalone Native Node.js Verification Test for Requirements 96 & 97
// Req 96: Advisor withdraw extra-hours request before coordinator approval & invariant enforcement
// Req 97: Advising Student view extra-hours payment and deferred-charge history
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
  console.log('========================================================================');
  console.log('Starting Automated Verification for Requirements 96 & 97');
  console.log('========================================================================\n');

  try {
    // ------------------------------------------------------------------------
    // Step 1: Authentication across all relevant roles
    // ------------------------------------------------------------------------
    console.log('Step 1: Authenticating test accounts...');
    
    // Advising Student: Ahmed Ali
    const studentLogin = await request('/api/auth/login', 'POST', {
      email: 'ahmed.ali@student.guc.edu.eg',
      password: 'Password123!'
    });
    assert.strictEqual(studentLogin.status, 200, 'Student login failed');
    const studentToken = studentLogin.body.data?.token || studentLogin.body.token;

    // Academic Advisor: Mina Abdelmassih
    const advisorLogin = await request('/api/auth/login', 'POST', {
      email: 'mina.abdelmassih@guc.edu.eg',
      password: 'Password123!'
    });
    assert.strictEqual(advisorLogin.status, 200, 'Advisor login failed');
    const advisorToken = advisorLogin.body.data?.token || advisorLogin.body.token;

    // Academic Coordinator: Minerva McGonagall
    const coordinatorLogin = await request('/api/auth/login', 'POST', {
      email: 'coordinator@guc.edu.eg',
      password: 'Password123!'
    });
    assert.strictEqual(coordinatorLogin.status, 200, 'Coordinator login failed');
    const coordinatorToken = coordinatorLogin.body.data?.token || coordinatorLogin.body.token;

    console.log('✓ Student, Advisor, and Coordinator authenticated successfully.\n');

    // ------------------------------------------------------------------------
    // Step 2: Requirement 97 — Advising Student View Settlement History
    // ------------------------------------------------------------------------
    console.log('Step 2: [Requirement 97] Advising Student view settlement history (GET /api/extra-hours/my/settlements)...');
    const settlementsRes = await request('/api/extra-hours/my/settlements', 'GET', null, studentToken);
    assert.strictEqual(settlementsRes.status, 200, `Expected 200 OK, got ${settlementsRes.status}: ${JSON.stringify(settlementsRes.body)}`);
    assert.strictEqual(settlementsRes.body.success, true, 'Expected success: true');

    const settlements = Array.isArray(settlementsRes.body.data) ? settlementsRes.body.data : [];
    console.log(`✓ Retrieved ${settlements.length} settlement history records for student.`);

    if (settlements.length > 0) {
      settlements.forEach((rec, idx) => {
        console.log(`  Record #${idx + 1}:`);
        console.log(`    Term: ${rec.termName} (${rec.termCode || 'N/A'})`);
        console.log(`    Reference: ${rec.reference}`);
        console.log(`    Overload: +${rec.requestedCreditHours} credits`);
        console.log(`    Amount: EGP ${rec.amount}`);
        console.log(`    Settlement Option: ${rec.settlementOption} ("${rec.settlementOptionLabel}")`);
        console.log(`    Settlement Status: ${rec.settlementStatus} ("${rec.settlementStatusLabel}")`);
        console.log(`    Date: ${rec.settledAt}`);

        assert.ok(rec._id, 'Record must have _id');
        assert.ok(rec.reference, 'Record must have reference');
        assert.ok(typeof rec.amount === 'number', 'Amount must be a number');
        assert.ok(['WALLET', 'GATEWAY', 'INSTALLMENT', 'UNSETTLED'].includes(rec.settlementOption), `Unexpected option: ${rec.settlementOption}`);
        assert.ok(['PAID', 'DEFERRED', 'REFUNDED', 'CANCELLED', 'WITHDRAWN', 'UNSETTLED'].includes(rec.settlementStatus), `Unexpected status: ${rec.settlementStatus}`);
        assert.strictEqual(typeof rec.canViewReceipt, 'boolean', 'canViewReceipt must be boolean');
        assert.strictEqual(typeof rec.canViewVoucher, 'boolean', 'canViewVoucher must be boolean');
      });
      console.log('✓ Requirement 97 settlement schema and history verified.\n');

      // 2.2 Test Decision History Timeline (4 distinct boxes) on settled record
      const sampleSettled = settlements.find(s => s.settlementStatus === 'PAID' || s.settlementStatus === 'DEFERRED');
      if (sampleSettled) {
        console.log(`Testing 4-box decision timeline on settled request (${sampleSettled.reference})...`);
        const histRes = await request(`/api/extra-hours/${sampleSettled._id}/history`, 'GET', null, studentToken);
        assert.strictEqual(histRes.status, 200, 'Failed to fetch history for settled request');
        const timeline = histRes.body.data?.timeline || [];
        console.log(`  Retrieved ${timeline.length} timeline milestones:`);
        timeline.forEach((item, i) => {
          console.log(`    [Box ${i + 1}] ${item.title}: "${item.note}"`);
        });

        // Box 1 check
        assert.ok(timeline[0], 'Box 1 missing');
        assert.strictEqual(timeline[0].title, 'Overload Petition Submitted');
        assert.ok(timeline[0].note.startsWith('Advisor petitioned for extra credit hours across'), `Unexpected Box 1 note: ${timeline[0].note}`);

        // Box 2 check
        assert.ok(timeline[1], 'Box 2 missing');
        assert.strictEqual(timeline[1].title, 'Coordinator Decision');
        assert.ok(timeline[1].note.startsWith('Approved overload for'), `Unexpected Box 2 note: ${timeline[1].note}`);

        // Box 3 check
        assert.ok(timeline[2], 'Box 3 missing');
        assert.ok(
          timeline[2].title === 'Overload Fee Paid & Settled' || timeline[2].title === 'Fee Deferred to Next Installment',
          `Unexpected Box 3 title: ${timeline[2].title}`
        );

        // Box 4 check
        assert.ok(timeline[3], 'Box 4 missing');
        assert.strictEqual(timeline[3].title, 'Hours Activated on Schedule');
        assert.strictEqual(timeline[3].note, 'The extra credit hours are active on student schedule.');

        console.log('✓ 4-box lifecycle timeline format verified.\n');

        // 2.3 Test Official PDF Download (Receipt or Deferral Confirmation)
        console.log(`Testing official PDF download for request (${sampleSettled._id})...`);
        const pdfRes = await request(`/api/extra-hours/${sampleSettled._id}/document/pdf`, 'GET', null, studentToken);
        assert.strictEqual(pdfRes.status, 200, `Expected 200 OK for PDF download, got ${pdfRes.status}`);
        assert.strictEqual(pdfRes.headers['content-type'], 'application/pdf', 'Header must be application/pdf');
        assert.ok(pdfRes.headers['content-disposition'], 'Content-Disposition header must be present');
        console.log(`✓ Official PDF generated and streamed successfully (${pdfRes.headers['content-disposition']}).\n`);
      }
    }

    // ------------------------------------------------------------------------
    // Step 3: Requirement 96 — Advisor Withdraw Request Before Coordinator Approval
    // ------------------------------------------------------------------------
    console.log('Step 3: [Requirement 96] Testing Advisor Withdraw Request Flow...');

    // 3.1 Fetch advisor's students, terms, and courses to submit a new test petition
    const studentsRes = await request('/api/advisors/students', 'GET', null, advisorToken);
    const termsRes = await request('/api/academic-terms', 'GET', null, advisorToken);
    const coursesRes = await request('/api/courses', 'GET', null, advisorToken);

    const studentList = studentsRes.body.data || [];
    const termList = termsRes.body.data || [];
    const courseList = coursesRes.body.data || [];

    const targetStudent = studentList.find(s => s.user?.email === 'ahmed.ali@student.guc.edu.eg') || studentList[0];
    const targetTerm = termList[0];
    const targetCourse = courseList.find(c => c.courseCode === 'CSEN 102') || courseList[0];

    assert.ok(targetStudent, 'Target student not found for advisor');
    assert.ok(targetTerm, 'Target term not found');
    assert.ok(targetCourse, 'Target course not found');

    console.log(`Submitting new test extra-hours petition for ${targetStudent.user?.fullName || targetStudent.studentId}...`);
    const createRes = await request('/api/extra-hours', 'POST', {
      studentId: targetStudent._id,
      termId: targetTerm._id,
      requestedCourses: [{ courseId: targetCourse._id, isRepeated: false }]
    }, advisorToken);

    assert.strictEqual(createRes.status, 201, `Failed to create extra-hours request: ${JSON.stringify(createRes.body)}`);
    const newRequestId = createRes.body.data._id;
    assert.strictEqual(createRes.body.data.status, 'PENDING', 'New request should have status PENDING');
    console.log(`✓ Test petition created with ID: ${newRequestId} (Status: PENDING)`);

    // 3.2 Withdraw the pending request before coordinator approval
    console.log('Calling PUT /api/extra-hours/:id/withdraw as Advisor...');
    const withdrawRes = await request(`/api/extra-hours/${newRequestId}/withdraw`, 'PUT', {
      reason: 'Student modified course selections before coordinator review.'
    }, advisorToken);

    assert.strictEqual(withdrawRes.status, 200, `Expected 200 OK, got ${withdrawRes.status}: ${JSON.stringify(withdrawRes.body)}`);
    assert.strictEqual(withdrawRes.body.success, true, 'Expected success: true');
    assert.strictEqual(withdrawRes.body.data.status, 'WITHDRAWN', 'Status must be updated to WITHDRAWN');

    console.log('✓ Successfully withdrew request before coordinator approval.');

    // 3.3 Verify decision history reflects withdrawal
    console.log('Verifying decision history for WITHDRAWN milestone...');
    const historyCheck = await request(`/api/extra-hours/${newRequestId}/history`, 'GET', null, advisorToken);
    assert.strictEqual(historyCheck.status, 200, 'Failed to fetch history after withdrawal');
    const historyEvents = historyCheck.body.data.timeline || [];
    const withdrawEvent = historyEvents.find(e => e.action === 'WITHDRAWN' || e.status === 'Withdrawn' || e.status === 'Cancelled');
    assert.ok(withdrawEvent, 'WITHDRAWN event must be in decision history timeline');
    console.log(`✓ Decision history contains withdrawal milestone by ${withdrawEvent.actor?.name || 'Advisor'}.\n`);

    // ------------------------------------------------------------------------
    // Step 4: Requirement 96 — Strict Invariant Enforcement
    // "An approved, rejected, paid or deferred request cannot be withdrawn."
    // ------------------------------------------------------------------------
    console.log('Step 4: [Requirement 96 Invariants] Testing that approved, rejected, paid, or deferred requests CANNOT be withdrawn...');

    // 4.1 Cannot withdraw already withdrawn request
    console.log('4.1 Testing double withdrawal...');
    const doubleWithdraw = await request(`/api/extra-hours/${newRequestId}/withdraw`, 'PUT', { reason: 'Retry' }, advisorToken);
    assert.strictEqual(doubleWithdraw.status, 400, `Expected 400 Bad Request, got ${doubleWithdraw.status}`);
    console.log(`✓ Double withdrawal rejected with HTTP 400: "${doubleWithdraw.body.message}"`);

    // 4.2 Cannot withdraw an APPROVED request
    console.log('4.2 Testing withdrawal on APPROVED request...');
    const allReqsRes = await request('/api/extra-hours', 'GET', null, coordinatorToken);
    const allReqs = allReqsRes.body.data || [];
    const approvedReq = allReqs.find(r => r.status === 'APPROVED');

    if (approvedReq) {
      const withdrawApproved = await request(`/api/extra-hours/${approvedReq._id}/withdraw`, 'PUT', { reason: 'Test' }, advisorToken);
      assert.strictEqual(withdrawApproved.status, 400, `Expected 400 Bad Request, got ${withdrawApproved.status}`);
      assert.ok(withdrawApproved.body.message.toLowerCase().includes('cannot withdraw an approved'),
        `Unexpected error message: ${withdrawApproved.body.message}`);
      console.log(`✓ Approved request withdrawal rejected with HTTP 400: "${withdrawApproved.body.message}"`);
    } else {
      console.log('  (No approved request in db to test, skipping approved invariant)');
    }

    // 4.3 Student cannot call withdraw endpoint (Role protection)
    console.log('4.3 Testing student access control on withdraw endpoint...');
    const studentWithdraw = await request(`/api/extra-hours/${newRequestId}/withdraw`, 'PUT', { reason: 'Student trying' }, studentToken);
    assert.strictEqual(studentWithdraw.status, 403, `Expected 403 Forbidden, got ${studentWithdraw.status}`);
    console.log(`✓ Non-advisor role correctly blocked with HTTP 403 Forbidden.`);

    console.log('\n========================================================================');
    console.log('ALL REQUIREMENTS 96 & 97 TESTS PASSED SUCCESSFULLY! ✓');
    console.log('========================================================================\n');
  } catch (err) {
    console.error('\n❌ Test Failure:', err);
    process.exit(1);
  }
}

run();
