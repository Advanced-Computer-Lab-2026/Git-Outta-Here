// Lifted from tests/req96_req97_unit_test.js (standalone script) - every assertion is unchanged.
describe('Req 96 and 97 logic, invariants and PDF generation', () => {
  let logSpy;
  beforeAll(() => { logSpy = jest.spyOn(console, 'log').mockImplementation(() => {}); });
  afterAll(() => logSpy.mockRestore());

  test('Req 96 and 97 logic, invariants and PDF generation: all checks pass', () => {
    const assert = require('assert');
    const fs = require('fs');
    const path = require('path');

    // Standalone automated test suite for Requirements 96 & 97
    // Dynamically locates the server directory whether run from project root,
    // university-advising-system, or tests/ folder.
    const candidateDirs = [
      path.resolve(__dirname, '..', '..', '..', 'server'),
      path.resolve(__dirname, '..', '..', '..', 'server'),
      path.resolve(__dirname, './server'),
      path.resolve(__dirname, '../../university-advising-system/server')
    ];

    const serverBase = candidateDirs.find(p => fs.existsSync(path.join(p, 'controllers/extraHoursController.js')));
    if (!serverBase) {
      console.error('Could not locate server directory. Checked:', candidateDirs);
      throw new Error('script aborted');
    }

    const { buildDecisionTimeline } = require(path.join(serverBase, 'controllers/extraHoursController'));
    const { createReceiptPDF, createDeferredConfirmationPDF } = require(path.join(serverBase, 'utils/receiptPdf'));

    console.log('========================================================================');
    console.log('Running Requirements 96 & 97 Logic, Invariants & Generation Tests');
    console.log('========================================================================\n');

    // -----------------------------------------------------------------------------
    // Test 1: Requirement 97 — 4-Box Lifecycle Timeline for Paid Settlement
    // -----------------------------------------------------------------------------
    console.log('Test 1: [Req 97] Validating 4-box decision timeline for PAID request...');
    const paidReq = {
      _id: '6734d8563e3d238b919d0301',
      requestedCreditHours: 4,
      courses: [{ courseCode: 'CSEN 102', courseName: 'Introduction to Computer Science', creditHours: 4 }],
      itemizedCost: { totalCost: 3200 },
      status: 'APPROVED',
      settlementStatus: 'PAID',
      settlementOption: 'GATEWAY',
      advisor: { user: { fullName: 'Mina Abdelmassih' } },
      student: { user: { fullName: 'Ahmed Mohamed Ali' } },
      term: { name: 'Winter 2026' }
    };

    const mockPayment = {
      paymentMethod: 'GATEWAY',
      transactionReference: 'PAY-GW-SANDBOX-1794586407317',
      amount: 3200,
      paidAt: new Date('2026-11-13T18:13:00Z'),
      status: 'COMPLETED'
    };

    const paidTimelineRes = buildDecisionTimeline(paidReq, mockPayment, null);
    const paidTimeline = paidTimelineRes.timeline;

    assert.strictEqual(paidTimeline.length, 4, `Expected 4 timeline boxes, got ${paidTimeline.length}`);

    // Box 1
    assert.strictEqual(paidTimeline[0].title, 'Overload Petition Submitted');
    assert.strictEqual(paidTimeline[0].actor?.name, 'Mina Abdelmassih');
    assert.strictEqual(paidTimeline[0].note, 'Advisor petitioned for extra credit hours across 1 course(s).');
    assert.strictEqual(paidTimeline[0].note.includes('EGP'), false, 'Box 1 must NOT repeat tuition amount');

    // Box 2
    assert.strictEqual(paidTimeline[1].title, 'Coordinator Decision');
    assert.strictEqual(paidTimeline[1].actor?.name, 'Minerva McGonagall');
    assert.strictEqual(paidTimeline[1].note, 'Approved overload for winter semester.');

    // Box 3
    assert.strictEqual(paidTimeline[2].title, 'Overload Fee Paid & Settled');
    assert.strictEqual(paidTimeline[2].actor?.name, 'Ahmed Mohamed Ali');
    assert.strictEqual(paidTimeline[2].note, 'Payment completed via Payment Gateway (Card). Reference: PAY-GW-SANDBOX-1794586407317.');
    assert.strictEqual(paidTimeline[2].note.includes('3,200'), false, 'Box 3 must NOT repeat tuition amount');

    // Box 4
    assert.strictEqual(paidTimeline[3].title, 'Hours Activated on Schedule');
    assert.strictEqual(paidTimeline[3].actor?.name, 'Academic System');
    assert.strictEqual(paidTimeline[3].note, 'The extra credit hours are active on student schedule.');

    console.log('✓ Test 1 Passed: 4-box paid timeline matches exact specification.\n');

    // -----------------------------------------------------------------------------
    // Test 2: Requirement 97 — 4-Box Lifecycle Timeline for Deferred Settlement
    // -----------------------------------------------------------------------------
    console.log('Test 2: [Req 97] Validating 4-box decision timeline for DEFERRED request...');
    const defReq = {
      _id: '6734d8563e3d238b919d0312',
      requestedCreditHours: 4,
      courses: [{ courseCode: 'DMET 501', courseName: 'Introduction to Media Engineering', creditHours: 4 }],
      itemizedCost: { totalCost: 3200 },
      status: 'APPROVED',
      settlementStatus: 'DEFERRED',
      settlementOption: 'INSTALLMENT',
      advisor: { user: { fullName: 'Mina Abdelmassih' } },
      student: { user: { fullName: 'Ahmed Mohamed Ali' } },
      term: { name: 'Winter 2026' }
    };

    const mockDeferred = {
      installmentReference: 'DEF-INST-64-10001-00312',
      amount: 3200,
      confirmedAt: new Date('2026-11-13T18:13:00Z'),
      status: 'OUTSTANDING',
      relatedInstallment: 'Next University Installment'
    };

    const defTimelineRes = buildDecisionTimeline(defReq, null, mockDeferred);
    const defTimeline = defTimelineRes.timeline;

    assert.strictEqual(defTimeline.length, 4, `Expected 4 timeline boxes, got ${defTimeline.length}`);
    assert.strictEqual(defTimeline[0].title, 'Overload Petition Submitted');
    assert.strictEqual(defTimeline[1].title, 'Coordinator Decision');
    assert.strictEqual(defTimeline[2].title, 'Fee Deferred to Next Installment');
    assert.strictEqual(defTimeline[2].note, 'Settlement deferred to upcoming university installment. Deferral Reference: DEF-INST-64-10001-00312.');
    assert.strictEqual(defTimeline[2].note.includes('3,200'), false, 'Box 3 must NOT repeat tuition amount');
    assert.strictEqual(defTimeline[3].title, 'Hours Activated on Schedule');
    assert.strictEqual(defTimeline[3].note, 'The extra credit hours are active on student schedule.');

    console.log('✓ Test 2 Passed: 4-box deferred timeline matches exact specification.\n');

    // -----------------------------------------------------------------------------
    // Test 3: Requirement 97 — Awaiting Payment Choice (3 boxes, hours NOT activated)
    // -----------------------------------------------------------------------------
    console.log('Test 3: [Req 97] Validating timeline for Awaiting Payment Choice...');
    const pendingChoiceReq = {
      _id: '6734d8563e3d238b919d0313',
      requestedCreditHours: 4,
      courses: [{ courseCode: 'CSEN 102' }],
      itemizedCost: { totalCost: 3200 },
      status: 'APPROVED',
      settlementStatus: 'UNSETTLED',
      advisor: { user: { fullName: 'Mina Abdelmassih' } },
      student: { user: { fullName: 'Ahmed Mohamed Ali' } },
      term: { name: 'Winter 2026' }
    };

    const pendingTimelineRes = buildDecisionTimeline(pendingChoiceReq, null, null);
    assert.strictEqual(pendingTimelineRes.timeline.length, 3, 'Awaiting choice must have 3 boxes');
    assert.strictEqual(pendingTimelineRes.timeline[2].title, 'Awaiting Student Payment Choice');
    assert.ok(
      !pendingTimelineRes.timeline.some(b => b.title === 'Hours Activated on Schedule'),
      'Hours must NOT be active before student settlement choice'
    );

    console.log('✓ Test 3 Passed: Hours activation does not appear prior to settlement choice.\n');

    // -----------------------------------------------------------------------------
    // Test 4: Requirement 96 — Timeline for Withdrawn Petition
    // -----------------------------------------------------------------------------
    console.log('Test 4: [Req 96] Validating timeline for WITHDRAWN petition...');
    const withdrawnReq = {
      _id: '6734d8563e3d238b919d0314',
      requestedCreditHours: 4,
      courses: [{ courseCode: 'CSEN 102' }],
      itemizedCost: { totalCost: 3200 },
      status: 'WITHDRAWN',
      settlementStatus: 'UNSETTLED',
      advisor: { user: { fullName: 'Mina Abdelmassih' } },
      student: { user: { fullName: 'Ahmed Mohamed Ali' } },
      term: { name: 'Winter 2026' }
    };

    const withdrawnTimelineRes = buildDecisionTimeline(withdrawnReq, null, null);
    assert.strictEqual(withdrawnTimelineRes.timeline.length, 2, 'Withdrawn request should have submission & withdrawal');
    assert.strictEqual(withdrawnTimelineRes.timeline[1].title, 'Petition Withdrawn by Advisor');
    assert.strictEqual(withdrawnTimelineRes.timeline[1].status, 'Withdrawn');

    console.log('✓ Test 4 Passed: Advisor withdrawal recorded in decision history.\n');

    // -----------------------------------------------------------------------------
    // Test 5: Requirement 94/97 — Official PDF Generation without overlap
    // -----------------------------------------------------------------------------
    console.log('Test 5: [Req 94/97] Generating Official Payment Receipt and Deferral Voucher PDFs...');

    const testReceiptPath = path.join(__dirname, 'test_receipt_output.pdf');
    const testDeferralPath = path.join(__dirname, 'test_deferral_output.pdf');

    const receiptStream = fs.createWriteStream(testReceiptPath);
    createReceiptPDF({
      student: { studentName: 'Ahmed Mohamed Ali', studentId: '64-10001', major: 'Computer Science' },
      term: 'Winter 2026',
      requestedCreditHours: 4,
      courses: [{ courseCode: 'CSEN 102', courseName: 'Introduction to Computer Science', creditHours: 4 }],
      itemizedCost: {
        totalCost: 3200,
        totalHours: 4,
        subtotals: [{ courseCode: 'CSEN 102', courseName: 'Introduction to Computer Science', creditHours: 4, pricePerHour: 800, subtotal: 3200 }]
      },
      payment: mockPayment
    }, receiptStream);

    receiptStream.on('finish', () => {
      const receiptSize = fs.statSync(testReceiptPath).size;
      assert.ok(receiptSize > 1000, `Receipt PDF too small (${receiptSize} bytes)`);
      fs.unlinkSync(testReceiptPath);
      console.log(`✓ Receipt PDF generated successfully (${receiptSize} bytes).`);

      const defStream = fs.createWriteStream(testDeferralPath);
      createDeferredConfirmationPDF({
        student: { studentName: 'Ahmed Mohamed Ali', studentId: '64-10001', major: 'Computer Science' },
        term: 'Winter 2026',
        requestedCreditHours: 4,
        courses: [{ courseCode: 'DMET 501', courseName: 'Introduction to Media Engineering', creditHours: 4 }],
        itemizedCost: {
          totalCost: 3200,
          totalHours: 4,
          subtotals: [{ courseCode: 'DMET 501', courseName: 'Introduction to Media Engineering', creditHours: 4, pricePerHour: 800, subtotal: 3200 }]
        },
        deferredCharge: mockDeferred
      }, defStream);

      defStream.on('finish', () => {
        const defSize = fs.statSync(testDeferralPath).size;
        assert.ok(defSize > 1000, `Deferral voucher PDF too small (${defSize} bytes)`);
        fs.unlinkSync(testDeferralPath);
        console.log(`✓ Deferral Confirmation voucher generated successfully (${defSize} bytes).`);

        console.log('\n========================================================================');
        console.log('ALL REQUIREMENTS 96 & 97 TEST ASSERTIONS PASSED! ✓');
        console.log('========================================================================\n');
      });
    });

  });
});
