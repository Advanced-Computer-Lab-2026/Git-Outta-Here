const request = require('supertest');
const mongoose = require('mongoose');
const config = require('../../server/config/env');
const app = require('../../server/server');
const User = require('../../server/models/User');
const Advisor = require('../../server/models/Advisor');
const Student = require('../../server/models/Student');
const Course = require('../../server/models/Course');
const AcademicTerm = require('../../server/models/AcademicTerm');
const ExtraHoursRequest = require('../../server/models/ExtraHoursRequest');
const ProcessedSchedule = require('../../server/models/ProcessedSchedule');
const Wallet = require('../../server/models/Wallet');
const WalletTransaction = require('../../server/models/WalletTransaction');
const Payment = require('../../server/models/Payment');
const DeferredCharge = require('../../server/models/DeferredCharge');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../server/config/env');
// Req. 91: a card payment needs a future expiry (MM/YY) and a 3-digit CVV; neither is stored.
const VALID_CARD = { expiry: `12/${String((new Date().getFullYear() + 2) % 100).padStart(2, '0')}`, cvv: '123' };

jest.setTimeout(90000);

describe('Requirements 90 & 91 Settlement Tests', () => {
  let studentUser, studentDoc, studentToken;
  let advisorDoc, activeTerm, testCourse;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 60000 });
    }

    // 1. Term
    activeTerm = await AcademicTerm.findOne() || await AcademicTerm.create({
      name: 'Winter 2026',
      status: 'ACTIVE',
      termStart: new Date('2026-10-01'),
      termEnd: new Date('2027-02-01'),
      teachingStart: new Date('2026-10-05'),
      teachingEnd: new Date('2027-01-15'),
      advisingDeadline: new Date('2026-11-20'),
      scheduleSwapDeadline: new Date('2026-11-10')
    });

    // 2. Advisor
    const advUser = await User.findOne({ email: 'mina.abdelmassih@guc.edu.eg' });
    if (advUser) {
      advisorDoc = await Advisor.findOne({ user: advUser._id });
    }

    // 3. Advising Student (Ahmed Ali)
    studentUser = await User.findOne({ email: 'ahmed.ali@student.guc.edu.eg' });
    if (studentUser) {
      studentDoc = await Student.findOne({ user: studentUser._id });
      studentToken = jwt.sign({ id: studentUser._id, role: 'STUDENT' }, JWT_SECRET);
    }

    // 4. Test Course
    testCourse = await Course.findOne({ courseCode: 'CSEN 102' }) || await Course.create({
      courseCode: 'CSEN 102',
      courseName: 'Intro to CS',
      creditHours: 4,
      courseType: 'core',
      faculty: 'MET',
      major: 'CS'
    });
  }, 90000);

  afterAll(async () => {
    await mongoose.connection.close();
  }, 90000);

  // ========================================================
  // Requirement 90: Choose Settlement (Next Installment)
  // ========================================================
  test('TC-166: Req. 90: Advising Student confirms adding approved extra-hours to next university installment', async () => {
    // Status is derived: start from a clean slate (no other requests, schedule still a draft)
    await ExtraHoursRequest.deleteMany({ student: studentDoc._id });
    await ProcessedSchedule.updateMany({ student: studentDoc._id }, { scheduleStatus: 'Draft' });

    // Create an approved request in Awaiting Payment Choice
    const extraReq = await ExtraHoursRequest.create({
      student: studentDoc._id,
      advisor: advisorDoc?._id || new mongoose.Types.ObjectId(),
      term: activeTerm._id,
      courses: [{
        course: testCourse._id,
        courseCode: testCourse.courseCode,
        courseName: testCourse.courseName,
        creditHours: 4,
        isRepeated: false
      }],
      requestedCreditHours: 4,
      itemizedCost: {
        totalHours: 4,
        subtotals: [{ courseCode: testCourse.courseCode, creditHours: 4, pricePerHour: 800, subtotal: 3200 }],
        totalCost: 3200
      },
      status: 'APPROVED',
      settlementOption: 'PENDING',
      settlementStatus: 'Awaiting Payment Choice'
    });

    // Student confirms choice: INSTALLMENT
    const res = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/settlement-choice`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ choice: 'INSTALLMENT' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.request.settlementOption).toBe('INSTALLMENT');
    expect(res.body.data.request.settlementStatus).toBe('Deferred to Next Installment');
    expect(res.body.data.request.isApplied).toBe(true);

    // Verify DeferredCharge record was created (Req. 90, 92)
    const deferred = await DeferredCharge.findOne({ extraHoursRequest: extraReq._id });
    expect(deferred).toBeDefined();
    expect(deferred.amount).toBe(3200);
    expect(deferred.status).toBe('OUTSTANDING');
    expect(deferred.installmentReference).toMatch(/^DEF-INST-/);

    // Verify Student workflow status was updated and hours activated
    const updatedStudent = await Student.findById(studentDoc._id);
    expect(updatedStudent.workflowStatus).toBe('Deferred to Next Installment');
    expect(updatedStudent.approvedExtraHours).toBeGreaterThanOrEqual(4);

    // Strict Requirement 92 Invariant: Amount must NOT also be charged to wallet or gateway
    const paymentRecord = await Payment.findOne({ extraHoursRequest: extraReq._id });
    expect(paymentRecord).toBeNull();
  });

  // ========================================================
  // Requirement 91: Pay Now via Wallet (Insufficient Balance)
  // ========================================================
  test('TC-164: Req. 91: Wallet payment is rejected when wallet balance is insufficient', async () => {
    const extraReq = await ExtraHoursRequest.create({
      student: studentDoc._id,
      advisor: advisorDoc?._id || new mongoose.Types.ObjectId(),
      term: activeTerm._id,
      courses: [{
        course: testCourse._id,
        courseCode: testCourse.courseCode,
        courseName: testCourse.courseName,
        creditHours: 3,
        isRepeated: false
      }],
      requestedCreditHours: 3,
      itemizedCost: {
        totalHours: 3,
        subtotals: [{ courseCode: testCourse.courseCode, creditHours: 3, pricePerHour: 800, subtotal: 2400 }],
        totalCost: 2400
      },
      status: 'APPROVED',
      settlementOption: 'PENDING',
      settlementStatus: 'Awaiting Payment Choice'
    });

    // Ensure wallet balance is below 2400 (e.g. 500)
    await Wallet.findOneAndUpdate(
      { student: studentUser._id },
      { student: studentUser._id, balance: 500 },
      { upsert: true }
    );

    const res = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ paymentMethod: 'WALLET' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/insufficient wallet balance/i);

    // Verify wallet was NOT deducted
    const wallet = await Wallet.findOne({ student: studentUser._id });
    expect(wallet.balance).toBe(500);
  });

  // ========================================================
  // Requirement 91: Pay Now via Wallet (Sufficient Balance)
  // ========================================================
  test('TC-163: Req. 91: Wallet payment succeeds with sufficient balance, records ledger debit, and applies hours', async () => {
    const extraReq = await ExtraHoursRequest.create({
      student: studentDoc._id,
      advisor: advisorDoc?._id || new mongoose.Types.ObjectId(),
      term: activeTerm._id,
      courses: [{
        course: testCourse._id,
        courseCode: testCourse.courseCode,
        courseName: testCourse.courseName,
        creditHours: 2,
        isRepeated: false
      }],
      requestedCreditHours: 2,
      itemizedCost: {
        totalHours: 2,
        subtotals: [{ courseCode: testCourse.courseCode, creditHours: 2, pricePerHour: 800, subtotal: 1600 }],
        totalCost: 1600
      },
      status: 'APPROVED',
      settlementOption: 'PENDING',
      settlementStatus: 'Awaiting Payment Choice'
    });

    // Set wallet balance to 5000
    await Wallet.findOneAndUpdate(
      { student: studentUser._id },
      { student: studentUser._id, balance: 5000 },
      { upsert: true }
    );

    const res = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ paymentMethod: 'WALLET' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.request.settlementOption).toBe('WALLET');
    expect(res.body.data.request.settlementStatus).toBe('Paid');
    expect(res.body.data.request.isApplied).toBe(true);

    // Verify wallet deduction: 5000 - 1600 = 3400
    const wallet = await Wallet.findOne({ student: studentUser._id });
    expect(wallet.balance).toBe(3400);

    // Verify WalletTransaction ledger debit
    const tx = await WalletTransaction.findOne({ wallet: wallet._id }).sort({ createdAt: -1 });
    expect(tx.type).toBe('debit');
    expect(tx.amount).toBe(1600);
    expect(tx.resultingBalance).toBe(3400);

    // Verify Payment record was created
    const payment = await Payment.findOne({ extraHoursRequest: extraReq._id });
    expect(payment).toBeDefined();
    expect(payment.paymentMethod).toBe('WALLET');
    expect(payment.amount).toBe(1600);
    expect(payment.status).toBe('COMPLETED');
  });

  // ========================================================
  // Requirement 91: Pay Now via Sandbox Payment Gateway
  // ========================================================
  test('TC-165: Req. 91: Gateway Sandbox payment succeeds, records payment, and stores NO credit card/CVV data', async () => {
    const extraReq = await ExtraHoursRequest.create({
      student: studentDoc._id,
      advisor: advisorDoc?._id || new mongoose.Types.ObjectId(),
      term: activeTerm._id,
      courses: [{
        course: testCourse._id,
        courseCode: testCourse.courseCode,
        courseName: testCourse.courseName,
        creditHours: 3,
        isRepeated: true // repeated = 1000/hr
      }],
      requestedCreditHours: 3,
      itemizedCost: {
        totalHours: 3,
        subtotals: [{ courseCode: testCourse.courseCode, creditHours: 3, pricePerHour: 1000, subtotal: 3000 }],
        totalCost: 3000
      },
      status: 'APPROVED',
      settlementOption: 'PENDING',
      settlementStatus: 'Awaiting Payment Choice'
    });

    const res = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        paymentMethod: 'GATEWAY', ...VALID_CARD,
        cardLast4: '8888',
        cardBrand: 'Mastercard Sandbox'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.request.settlementOption).toBe('GATEWAY');
    expect(res.body.data.request.settlementStatus).toBe('Paid');
    expect(res.body.data.request.isApplied).toBe(true);

    // Verify Payment record in DB
    const payment = await Payment.findOne({ extraHoursRequest: extraReq._id });
    expect(payment).toBeDefined();
    expect(payment.paymentMethod).toBe('GATEWAY');
    expect(payment.amount).toBe(3000);
    expect(payment.transactionReference).toMatch(/^PAY-GW-SANDBOX-/);
    expect(payment.gatewayMetadata.sandbox).toBe(true);
    expect(payment.gatewayMetadata.cardLast4).toBe('8888');

    // Strict security assertion: No CVV or card number fields exist
    expect(payment.cvv).toBeUndefined();
    expect(payment.cardNumber).toBeUndefined();
    expect(payment.password).toBeUndefined();
  });

  // ========================================================
  // Requirement 93: Retry Failed or Cancelled Payment (Advising Student)
  // ========================================================
  test('TC-167: Req. 93: Advising Student retries a failed/cancelled gateway payment and succeeds without state corruption or double charges', async () => {
    const studentBefore = await Student.findById(studentDoc._id);
    const initialHours = studentBefore.approvedExtraHours || 0;

    // Status is derived: no other requests, and the student already accepted the schedule
    await ExtraHoursRequest.deleteMany({ student: studentDoc._id });
    await ProcessedSchedule.updateMany({ student: studentDoc._id }, { scheduleStatus: 'Ready to Process' });

    const extraReq = await ExtraHoursRequest.create({
      student: studentDoc._id,
      advisor: advisorDoc?._id || new mongoose.Types.ObjectId(),
      term: activeTerm._id,
      courses: [{
        course: testCourse._id,
        courseCode: testCourse.courseCode,
        courseName: testCourse.courseName,
        creditHours: 4,
        isRepeated: false
      }],
      requestedCreditHours: 4,
      itemizedCost: {
        totalHours: 4,
        subtotals: [{ courseCode: testCourse.courseCode, creditHours: 4, pricePerHour: 800, subtotal: 3200 }],
        totalCost: 3200
      },
      status: 'APPROVED',
      settlementOption: 'PENDING',
      settlementStatus: 'Awaiting Payment Choice',
      isApplied: false
    });

    // 1. Attempt with declining card (ending in 0002)
    const failRes = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        paymentMethod: 'GATEWAY', ...VALID_CARD,
        testCardNumber: '4000000000000002'
      });

    expect(failRes.status).toBe(402);
    expect(failRes.body.success).toBe(false);
    expect(failRes.body.message).toMatch(/declined/i);

    // Verify request is STILL open and hours are NOT credited
    const reqAfterFail = await ExtraHoursRequest.findById(extraReq._id);
    expect(reqAfterFail.settlementStatus).toBe('Failed'); // still open: the student may retry or defer
    expect(reqAfterFail.isApplied).toBe(false);

    const studentAfterFail = await Student.findById(studentDoc._id);
    expect(studentAfterFail.approvedExtraHours).toBe(initialHours);

    // Verify NO completed payment record was created
    const paymentAfterFail = await Payment.findOne({ extraHoursRequest: extraReq._id });
    expect(paymentAfterFail).toBeNull();

    // 2. Attempt cancellation simulation
    const cancelRes = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        paymentMethod: 'GATEWAY', ...VALID_CARD,
        cancelled: true
      });

    expect(cancelRes.status).toBe(400);
    expect(cancelRes.body.message).toMatch(/cancelled/i);

    // 3. RETRY with valid card (ending in 4242)
    const retryRes = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        paymentMethod: 'GATEWAY', ...VALID_CARD,
        testCardNumber: '4242424242424242',
        cardLast4: '4242',
        cardBrand: 'Visa Sandbox'
      });

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.success).toBe(true);
    expect(retryRes.body.data.request.settlementStatus).toBe('Paid');
    expect(retryRes.body.data.request.isApplied).toBe(true);

    // Verify hours ARE NOW activated upon successful retry
    const studentAfterSuccess = await Student.findById(studentDoc._id);
    expect(studentAfterSuccess.approvedExtraHours).toBe(initialHours + 4);
    expect(studentAfterSuccess.workflowStatus).toBe('Ready to Process');

    // Verify completed payment record was stored
    const paymentRecord = await Payment.findOne({ extraHoursRequest: extraReq._id });
    expect(paymentRecord).toBeDefined();
    expect(paymentRecord.status).toBe('COMPLETED');
    expect(paymentRecord.amount).toBe(3200);

    // 4. Verify duplicate retry after already PAID is rejected
    const dupRes = await request(app)
      .post(`/api/extra-hours/${extraReq._id}/pay`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        paymentMethod: 'GATEWAY', ...VALID_CARD,
        testCardNumber: '4242424242424242'
      });

    expect(dupRes.status).toBe(400);
    expect(dupRes.body.message).toMatch(/already been paid/i);
  });
});
