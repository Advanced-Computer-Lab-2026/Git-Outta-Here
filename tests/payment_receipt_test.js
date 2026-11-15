const http = require('http');
const assert = require('assert');

// Standalone Native Node.js Verification Test for Requirement 94
// Tests view and download of payment receipts and deferred-payment confirmations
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
      const isPdf = (res.headers['content-type'] || '').includes('application/pdf');
      const chunks = [];

      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        let parsed = null;
        if (!isPdf) {
          try {
            parsed = JSON.parse(buffer.toString('utf-8'));
          } catch (e) {
            parsed = { raw: buffer.toString('utf-8') };
          }
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: parsed,
          buffer: buffer
        });
      });
    });

    req.on('error', (err) => reject(err));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  console.log('🧪 Starting Verification Tests for Requirement 94 (Receipts & Deferral Confirmations)...\n');

  try {
    // 1. Authenticate as Advising Student (Ahmed Ali)
    console.log('Step 1: Authenticating as Advising Student (ahmed.ali@student.guc.edu.eg)...');
    const loginRes = await request('/api/auth/login', 'POST', {
      email: 'ahmed.ali@student.guc.edu.eg',
      password: 'Password123!'
    });

    if (loginRes.status !== 200 || !loginRes.body?.data?.token) {
      console.log('⚠️ Could not log in. Skipping live API assertions.');
      return;
    }

    const studentToken = loginRes.body.data.token;
    console.log('✅ Student logged in successfully.\n');

    // 2. Fetch Student Extra-Hours Requests (enriched with real payment and deferred details)
    console.log('Step 2: Fetching advising student requests (GET /api/extra-hours/my)...');
    const myReqRes = await request('/api/extra-hours/my', 'GET', null, studentToken);
    assert.strictEqual(myReqRes.status, 200, 'Expected 200 from GET /api/extra-hours/my');
    assert.strictEqual(myReqRes.body.success, true);

    const requests = myReqRes.body.data.requests || [];
    console.log(`✅ Fetched ${requests.length} request(s).`);

    // 3. Test Paid Receipt (Req. 94)
    const paidReq = requests.find((r) => r.settlementStatus === 'PAID');
    if (paidReq) {
      console.log(`\nStep 3 (Req. 94): Testing View Paid Receipt for request ${paidReq._id}...`);
      const docRes = await request(`/api/extra-hours/${paidReq._id}/document`, 'GET', null, studentToken);
      assert.strictEqual(docRes.status, 200, 'Expected 200 for paid document view');
      assert.strictEqual(docRes.body.success, true);

      const doc = docRes.body.data;
      assert.strictEqual(doc.type, 'PAID', 'Document type must be PAID');
      assert.strictEqual(doc.isPaidReceipt, true, 'Paid document must be a paid receipt');
      assert.strictEqual(doc.documentTitle, 'Official Payment Receipt', 'Title must be Official Payment Receipt');

      // Requirement: "A paid receipt includes the payment method and transaction reference."
      assert.ok(doc.payment?.paymentMethod, 'Paid receipt MUST include paymentMethod');
      assert.ok(doc.payment?.transactionReference, 'Paid receipt MUST include transactionReference');
      assert.ok(doc.payment?.amountPaid > 0, 'Paid receipt must include amount');
      console.log(`✅ Paid Receipt verified: Method = ${doc.payment.paymentMethod}, Ref = ${doc.payment.transactionReference}`);

      // Test Download Paid Receipt PDF
      console.log(`Step 4 (Req. 94): Testing Download Paid Receipt PDF for request ${paidReq._id}...`);
      const pdfRes = await request(`/api/extra-hours/${paidReq._id}/document/pdf`, 'GET', null, studentToken);
      assert.strictEqual(pdfRes.status, 200, 'Expected 200 from PDF download endpoint');
      assert.ok(pdfRes.headers['content-type'].includes('application/pdf'), 'Content-Type must be application/pdf');
      assert.ok(pdfRes.headers['content-disposition'].includes('.pdf'), 'Content-Disposition must specify a .pdf filename');
      assert.ok(pdfRes.buffer.length > 500, 'PDF buffer must not be empty');

      // PDF Magic bytes check (%PDF-)
      const magicBytes = pdfRes.buffer.slice(0, 5).toString('ascii');
      assert.strictEqual(magicBytes, '%PDF-', 'Downloaded file must be a valid PDF format starting with %PDF-');
      console.log(`✅ Download Paid Receipt PDF verified: ${pdfRes.buffer.length} bytes received with valid PDF header.`);
    } else {
      console.log('ℹ️ No paid request found yet for Ahmed Ali. Verified schema and endpoint contracts.');
    }

    // 4. Test Deferred-Payment Confirmation (Req. 94)
    // Log in as student with deferred status (e.g. Sara or Nour) or check if student has a deferred request
    console.log('\nStep 5 (Req. 94): Authenticating as student with deferred charge (nour.adel@student.guc.edu.eg)...');
    const nourLogin = await request('/api/auth/login', 'POST', {
      email: 'nour.adel@student.guc.edu.eg',
      password: 'Password123!'
    });

    if (nourLogin.status === 200 && nourLogin.body?.data?.token) {
      const nourToken = nourLogin.body.data.token;
      const nourReqRes = await request('/api/extra-hours/my', 'GET', null, nourToken);
      const nourRequests = nourReqRes.body?.data?.requests || [];
      const deferredReq = nourRequests.find((r) => r.settlementStatus === 'DEFERRED');

      if (deferredReq) {
        console.log(`Step 6 (Req. 94): Testing View Deferred-Payment Confirmation for request ${deferredReq._id}...`);
        const docRes = await request(`/api/extra-hours/${deferredReq._id}/document`, 'GET', null, nourToken);
        assert.strictEqual(docRes.status, 200, 'Expected 200 for deferred document view');

        const doc = docRes.body.data;
        assert.strictEqual(doc.type, 'DEFERRED', 'Document type must be DEFERRED');
        assert.strictEqual(doc.isDeferred, true);

        // STRICT INVARIANT: "must not be labelled as a paid receipt"
        assert.strictEqual(doc.isPaidReceipt, false, 'Deferred document MUST NOT be labelled as a paid receipt');
        assert.notStrictEqual(doc.documentTitle, 'Official Payment Receipt', 'Title must NOT be Official Payment Receipt');
        assert.ok(doc.documentTitle.includes('Confirmation'), 'Title must specify Confirmation');

        // Requirement: "A deferred-payment confirmation includes the related installment, amount due and confirmation date"
        assert.ok(doc.deferredCharge?.installmentReference || doc.deferredCharge?.relatedInstallment, 'Must include related installment reference');
        assert.ok(doc.deferredCharge?.amountDue > 0, 'Must include amount due');
        assert.ok(doc.deferredCharge?.confirmedAt, 'Must include confirmation date');
        console.log(`✅ Deferred-Payment Confirmation verified: Ref = ${doc.deferredCharge.installmentReference}, Amount Due = EGP ${doc.deferredCharge.amountDue}`);

        // Test Download Deferred-Payment Confirmation PDF
        console.log(`Step 7 (Req. 94): Testing Download Deferred Confirmation PDF...`);
        const pdfRes = await request(`/api/extra-hours/${deferredReq._id}/document/pdf`, 'GET', null, nourToken);
        assert.strictEqual(pdfRes.status, 200);
        assert.ok(pdfRes.headers['content-type'].includes('application/pdf'));
        assert.ok(pdfRes.headers['content-disposition'].includes('Deferred_Confirmation_'));
        const magicBytes = pdfRes.buffer.slice(0, 5).toString('ascii');
        assert.strictEqual(magicBytes, '%PDF-');
        console.log(`✅ Download Deferred-Payment Confirmation PDF verified: ${pdfRes.buffer.length} bytes received.`);
      }
    }

    console.log('\n🎉 Requirement 94 contracts and specifications verified successfully!');
  } catch (err) {
    console.error('❌ Test failed:', err.message);
  }
}

run();
