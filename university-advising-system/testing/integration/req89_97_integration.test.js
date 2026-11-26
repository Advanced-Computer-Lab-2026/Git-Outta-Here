/**
 * Requirements 89-97 (wallet and extra-hours settlement): integration tests over the real HTTP routes.
 *
 *   cd server && npx jest tests/req89_97_integration.test.js --forceExit
 *
 * Needs the MongoDB connection from .env. The suite creates its OWN throwaway students, wallets, requests
 * and payments (names start with "Req89-97") and deletes all of them afterwards, so seeded data such as
 * Ahmed Ali's wallet is never touched.
 *
 */
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('../../server/config/env');
const app = require('../../server/server');

const User = require('../../server/models/User');
const Student = require('../../server/models/Student');
const Advisor = require('../../server/models/Advisor');
const AcademicTerm = require('../../server/models/AcademicTerm');
const Course = require('../../server/models/Course');
const Wallet = require('../../server/models/Wallet');
const WalletTransaction = require('../../server/models/WalletTransaction');
const ExtraHoursRequest = require('../../server/models/ExtraHoursRequest');
const ProcessedSchedule = require('../../server/models/ProcessedSchedule');
const DraftSchedule = require('../../server/models/DraftSchedule');
const Payment = require('../../server/models/Payment');
const DeferredCharge = require('../../server/models/DeferredCharge');
const Notification = require('../../server/models/Notification');
// Req. 91: a card payment needs a future expiry (MM/YY) and a 3-digit CVV; neither is stored.
const VALID_CARD = { expiry: `12/${String((new Date().getFullYear() + 2) % 100).padStart(2, '0')}`, cvv: '123' };

jest.setTimeout(180000);
// Atlas occasionally drops a connection mid-run on some networks. Each test builds its own data, so a retry
// is safe; a genuine failure still fails all three attempts.
jest.retryTimes(2);

const STAMP = Date.now();
const FULL_TEST_CARD = '4242424242424242';

let term;
let course;
let advisorDoc;
let advisorUser;
let otherAdvisorDoc;
let otherAdvisorUser;
let coordinatorUser;
let A; // main student
let B; // another student (ownership checks)
let C; // student used for the settlement-history tests
const createdUserIds = [];
const createdStudentIds = [];

const sign = (user, role) => jwt.sign({ id: String(user._id), role }, config.JWT_SECRET);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function makeStudent(tag, balance = 0) {
  const user = await User.create({
    fullName: `Req89-97 Student ${tag}`,
    email: `req89-97.${tag}.${STAMP}@student.guc.edu.eg`,
    password: 'not-a-real-password-hash',
    role: 'STUDENT'
  });
  const student = await Student.create({
    user: user._id,
    studentId: `99-${String(STAMP).slice(-6)}${tag}`,
    studentType: 'ADVISING',
    faculty: 'MET',
    major: 'CS',
    currentSemester: 7,
    gpa: 3.0,
    academicStanding: 'GOOD_ACADEMIC_STANDING',
    // The petitions in this suite are written by advisorDoc, so its students are assigned to that advisor.
    advisor: advisorDoc._id
  });
  const wallet = await Wallet.create({ student: user._id, balance });
  createdUserIds.push(user._id);
  createdStudentIds.push(student._id);
  return { user, student, wallet, token: sign(user, 'STUDENT'), studentId: student.studentId };
}

async function setWallet(s, balance) {
  const wallet = await Wallet.findOne({ student: s.user._id });
  await WalletTransaction.deleteMany({ wallet: wallet._id });
  wallet.balance = balance;
  await wallet.save();
}

const walletBalance = async (s) => (await Wallet.findOne({ student: s.user._id })).balance;
const approvedHours = async (s) => (await Student.findById(s.student._id)).approvedExtraHours || 0;

async function makeRequest(s, over = {}) {
  const hours = over.hours || 4;
  const rate = over.rate || 800;
  const { hours: _h, rate: _r, ...rest } = over;
  return ExtraHoursRequest.create({
    student: s.student._id,
    advisor: advisorDoc._id,
    term: term._id,
    courses: [{
      course: course._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: hours,
      isRepeated: rate === 1000
    }],
    requestedCreditHours: hours,
    itemizedCost: {
      totalHours: hours,
      subtotals: [{ courseCode: course.courseCode, creditHours: hours, pricePerHour: rate, subtotal: hours * rate }],
      totalCost: hours * rate
    },
    status: 'APPROVED',
    settlementOption: 'PENDING',
    settlementStatus: 'Awaiting Payment Choice',
    ...rest
  });
}

const walletHistory = (studentId, token) => {
  const r = request(app).get(`/api/wallet/history/${studentId}`);
  return token ? r.set(auth(token)) : r;
};
const choose = (id, token, choice) => request(app).post(`/api/extra-hours/${id}/settlement-choice`).set(auth(token)).send({ choice });
const pay = (id, token, body) => request(app).post(`/api/extra-hours/${id}/pay`).set(auth(token)).send(body);
// A request must be cancelled before its payment can be reversed (Req. 102).
const refund = async (id) => {
  await request(app).patch(`/api/extra-hours/${id}/cancel`).set(auth(sign(coordinatorUser, 'COORDINATOR'))).send({ reason: 'reversal' });
  return request(app).post(`/api/extra-hours/${id}/refund`).set(auth(sign(coordinatorUser, 'COORDINATOR'))).send({});
};
const history = (id, token) => request(app).get(`/api/extra-hours/${id}/history`).set(auth(token));
const document = (id, token) => request(app).get(`/api/extra-hours/${id}/document`).set(auth(token));
const pdf = (id, token, query = '') =>
  request(app)
    .get(`/api/extra-hours/${id}/document/pdf${query}`)
    .set(auth(token))
    .buffer(true)
    .parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
const withdraw = (id, token, body = {}) => request(app).put(`/api/extra-hours/${id}/withdraw`).set(auth(token)).send(body);

beforeAll(async () => {
  mongoose.set('bufferTimeoutMS', 60000);
  // Atlas connections from some home/ISP networks time out now and then: retry before giving up.
  for (let attempt = 1; mongoose.connection.readyState === 0; attempt++) {
    try {
      await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
    } catch (err) {
      if (attempt >= 6) throw err;
      await mongoose.disconnect().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  term = await AcademicTerm.findOne();
  course = await Course.findOne({ courseCode: 'CSEN 102' }) || await Course.findOne();
  const advisors = await Advisor.find().limit(5);
  advisorDoc = advisors[0];
  advisorUser = await User.findById(advisorDoc.user);
  otherAdvisorDoc = advisors.find((a) => String(a._id) !== String(advisorDoc._id));
  otherAdvisorUser = otherAdvisorDoc ? await User.findById(otherAdvisorDoc.user) : null;
  coordinatorUser = await User.findOne({ role: 'COORDINATOR' });

  expect(term).toBeTruthy();
  expect(course).toBeTruthy();
  expect(advisorDoc && advisorUser).toBeTruthy();
  expect(coordinatorUser).toBeTruthy();

  A = await makeStudent('A', 0);
  B = await makeStudent('B', 0);
  C = await makeStudent('C', 20000);
}, 180000);

afterAll(async () => {
  try {
    const requests = await ExtraHoursRequest.find({ student: { $in: createdStudentIds } }).select('_id');
    const requestIds = requests.map((r) => r._id);
    const wallets = await Wallet.find({ student: { $in: createdUserIds } }).select('_id');

    await Payment.deleteMany({ extraHoursRequest: { $in: requestIds } });
    await DeferredCharge.deleteMany({ extraHoursRequest: { $in: requestIds } });
    await WalletTransaction.deleteMany({ wallet: { $in: wallets.map((w) => w._id) } });
    await Wallet.deleteMany({ student: { $in: createdUserIds } });
    await ExtraHoursRequest.deleteMany({ _id: { $in: requestIds } });
    await Notification.deleteMany({ userId: { $in: createdUserIds } });
    await Student.deleteMany({ _id: { $in: createdStudentIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  } finally {
    await mongoose.connection.close();
  }
}, 180000);

// ===========================================================================
// Req. 89: wallet balance and transaction history
// ===========================================================================
describe('Req. 89: view my wallet balance and transaction history', () => {
  beforeEach(() => setWallet(A, 0));

  test('a new wallet shows a zero balance and no transactions', async () => {
    const res = await walletHistory(A.studentId, A.token);
    expect(res.status).toBe(200);
    expect(res.body.data.balance).toBe(0);
    expect(res.body.data.transactions).toEqual([]);
  });

  test('a student with no wallet sees an empty wallet, not an error', async () => {
    await Wallet.deleteOne({ student: A.user._id });
    try {
      const res = await walletHistory(A.studentId, A.token);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ balance: 0, transactions: [] });
    } finally {
      await Wallet.create({ student: A.user._id, balance: 0 });
    }
  });

  test('TC-161: every entry shows amount, type, date, related request and the resulting balance, newest first', async () => {
    const wallet = await Wallet.findOne({ student: A.user._id });
    const reqId = new mongoose.Types.ObjectId();
    await WalletTransaction.create([
      { wallet: wallet._id, amount: 500, type: 'refund', relatedRequest: reqId, resultingBalance: 500, createdAt: new Date('2026-11-01T10:00:00Z') },
      { wallet: wallet._id, amount: 200, type: 'debit', relatedRequest: `Extra Hours Payment: Request #${reqId}`, resultingBalance: 300, createdAt: new Date('2026-11-02T10:00:00Z') },
      { wallet: wallet._id, amount: 1000, type: 'payment', relatedRequest: 'Initial Tuition Payment', resultingBalance: 1300, createdAt: new Date('2026-11-03T10:00:00Z') }
    ]);
    await Wallet.updateOne({ _id: wallet._id }, { balance: 1300 });

    const res = await walletHistory(A.studentId, A.token);
    expect(res.status).toBe(200);
    const { balance, transactions } = res.body.data;
    expect(balance).toBe(1300);
    expect(transactions.map((t) => t.type)).toEqual(['payment', 'debit', 'refund']); // newest first
    transactions.forEach((t) => {
      expect(typeof t.amount).toBe('number');
      expect(t.type).toBeTruthy();
      expect(new Date(t.createdAt).toString()).not.toBe('Invalid Date');
      expect(t.relatedRequest).toBeDefined();
      expect(typeof t.resultingBalance).toBe('number');
    });
    expect(transactions[0].resultingBalance).toBe(balance); // the latest entry equals the balance
  });

  test('paying with the wallet appears as a debit and lowers the balance', async () => {
    await setWallet(A, 5000);
    const r = await makeRequest(A, { hours: 2 }); // EGP 1,600
    const res = await pay(r._id, A.token, { paymentMethod: 'WALLET' });
    expect(res.status).toBe(200);

    const hist = await walletHistory(A.studentId, A.token);
    expect(hist.body.data.balance).toBe(3400);
    const [latest] = hist.body.data.transactions;
    expect(latest.type).toBe('debit');
    expect(latest.amount).toBe(1600);
    expect(latest.resultingBalance).toBe(3400);
    expect(String(latest.relatedRequest)).toContain(String(r._id));
  });

  test('a refund appears as a credit, restores the balance, and cannot be repeated', async () => {
    await setWallet(A, 5000);
    const r = await makeRequest(A, { hours: 2 });
    await pay(r._id, A.token, { paymentMethod: 'WALLET' });

    const ok = await refund(r._id);
    expect(ok.status).toBe(200);

    const hist = await walletHistory(A.studentId, A.token);
    expect(hist.body.data.balance).toBe(5000);
    const [latest] = hist.body.data.transactions;
    expect(latest.type).toBe('refund');
    expect(latest.amount).toBe(1600);
    expect(latest.resultingBalance).toBe(5000);

    const again = await refund(r._id);
    expect(again.status).toBe(400);
    expect(await walletBalance(A)).toBe(5000); // never refunded twice
  });

  test('TC-290: the ledger is consistent: each resulting balance follows from the one before it', async () => {
    await setWallet(A, 5000);
    const r1 = await makeRequest(A, { hours: 2 }); // 1,600
    const r2 = await makeRequest(A, { hours: 1 }); // 800
    await pay(r1._id, A.token, { paymentMethod: 'WALLET' });
    await pay(r2._id, A.token, { paymentMethod: 'WALLET' });
    await refund(r1._id);

    const { transactions } = (await walletHistory(A.studentId, A.token)).body.data;
    const oldestFirst = [...transactions].reverse();
    let running = 5000;
    oldestFirst.forEach((t) => {
      running += t.type === 'debit' ? -t.amount : t.amount;
      expect(t.resultingBalance).toBe(running);
    });
    expect(running).toBe(await walletBalance(A));
    expect(running).toBe(5000 - 1600 - 800 + 1600);
  });

  test('my extra-hours requests also report the current wallet balance', async () => {
    await setWallet(A, 1234);
    const res = await request(app).get('/api/extra-hours/my').set(auth(A.token));
    expect(res.status).toBe(200);
    expect(res.body.data.walletBalance).toBe(1234);
  });

  test('the wallet history requires a login', async () => {
    const res = await walletHistory(A.studentId);
    expect(res.status).toBe(401);
  });

  test('a student cannot read another student\'s wallet', async () => {
    await setWallet(A, 777);
    const res = await walletHistory(A.studentId, B.token);
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain('777');
  });

  test('the coordinator can look up a student\'s wallet, but an advisor cannot', async () => {
    await setWallet(A, 321);
    const asCoordinator = await walletHistory(A.studentId, sign(coordinatorUser, 'COORDINATOR'));
    expect(asCoordinator.status).toBe(200);
    expect(asCoordinator.body.data.balance).toBe(321);
    expect((await walletHistory(A.studentId, sign(advisorUser, 'ADVISOR'))).status).toBe(403);
  });
});

// ===========================================================================
// Req. 90: choose to pay now or add the amount to the next installment
// ===========================================================================
describe('Req. 90: settlement choice', () => {
  test('TC-162: "Pay now" returns the cost and wallet balance and keeps the request awaiting a choice', async () => {
    await setWallet(A, 5000);
    const r = await makeRequest(A);
    const res = await choose(r._id, A.token, 'PAY_NOW');
    expect(res.status).toBe(200);
    expect(res.body.data.choice).toBe('PAY_NOW');
    expect(res.body.data.totalCost).toBe(3200);
    expect(res.body.data.walletBalance).toBe(5000);
    expect(res.body.data.sufficientWalletBalance).toBe(true);

    const after = await ExtraHoursRequest.findById(r._id);
    expect(after.settlementStatus).toBe('Awaiting Payment Choice'); // still waiting until one option is confirmed
    expect(after.settlementOption).toBe('PENDING');
    expect(after.isApplied).toBe(false);
  });

  test('"Pay now" says when the wallet cannot cover the amount', async () => {
    await setWallet(A, 100);
    const r = await makeRequest(A);
    const res = await choose(r._id, A.token, 'PAY_NOW');
    expect(res.body.data.sufficientWalletBalance).toBe(false);
    expect(res.body.data.walletBalance).toBe(100);
  });

  test('the choice must be INSTALLMENT or PAY_NOW', async () => {
    const r = await makeRequest(A);
    expect((await choose(r._id, A.token, 'MAYBE')).status).toBe(400);
    expect((await choose(r._id, A.token, undefined)).status).toBe(400);
  });

  test('TC-437: only an approved request can be settled', async () => {
    const r = await makeRequest(A, { status: 'PENDING', settlementStatus: null });
    const res = await choose(r._id, A.token, 'INSTALLMENT');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not approved/i);
  });

  test('a student cannot choose for someone else\'s request', async () => {
    const r = await makeRequest(A);
    const res = await choose(r._id, B.token, 'INSTALLMENT');
    expect(res.status).toBe(403);
    expect((await ExtraHoursRequest.findById(r._id)).settlementStatus).toBe('Awaiting Payment Choice');
  });

  test('only students can choose a settlement option', async () => {
    const r = await makeRequest(A);
    const res = await choose(r._id, sign(advisorUser, 'ADVISOR'), 'INSTALLMENT');
    expect(res.status).toBe(403);
  });

  test('TC-438: an already paid request cannot be settled again', async () => {
    const r = await makeRequest(A, { settlementStatus: 'Paid', settlementOption: 'WALLET', isApplied: true });
    const res = await choose(r._id, A.token, 'INSTALLMENT');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/already been paid/i);
  });

  test('a request that does not exist returns 404', async () => {
    const res = await choose(new mongoose.Types.ObjectId(), A.token, 'INSTALLMENT');
    expect(res.status).toBe(404);
  });

  test('a login is required', async () => {
    const r = await makeRequest(A);
    const res = await request(app).post(`/api/extra-hours/${r._id}/settlement-choice`).send({ choice: 'INSTALLMENT' });
    expect(res.status).toBe(401);
  });
});

// ===========================================================================
// Req. 91: pay now with the wallet or the sandbox gateway
// ===========================================================================
describe('Req. 91: pay the approved amount now', () => {
  test('TC-164, TC-294: wallet: an insufficient balance is refused and nothing changes', async () => {
    await setWallet(A, 500);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A); // 3,200
    const res = await pay(r._id, A.token, { paymentMethod: 'WALLET' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/insufficient wallet balance/i);
    expect(await walletBalance(A)).toBe(500);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
    expect(await approvedHours(A)).toBe(hoursBefore);
    expect((await ExtraHoursRequest.findById(r._id)).settlementStatus).toBe('Awaiting Payment Choice');
  });

  test('TC-163: wallet: a sufficient balance pays in full, records a debit and a payment, and activates the hours', async () => {
    await setWallet(A, 5000);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A, { hours: 2 }); // 1,600
    const res = await pay(r._id, A.token, { paymentMethod: 'WALLET' });
    expect(res.status).toBe(200);
    expect(res.body.data.request.settlementStatus).toBe('Paid');
    expect(res.body.data.request.settlementOption).toBe('WALLET');

    expect(await walletBalance(A)).toBe(3400);
    const payment = await Payment.findOne({ extraHoursRequest: r._id });
    expect(payment.status).toBe('COMPLETED');
    expect(payment.paymentMethod).toBe('WALLET');
    expect(payment.amount).toBe(1600);
    expect(payment.transactionReference).toMatch(/^PAY-WALLET-/);
    expect(await approvedHours(A)).toBe(hoursBefore + 2);
  });

  test('TC-293: wallet: the exact balance is enough (no split payments are needed)', async () => {
    await setWallet(A, 1600);
    const r = await makeRequest(A, { hours: 2 });
    const res = await pay(r._id, A.token, { paymentMethod: 'WALLET' });
    expect(res.status).toBe(200);
    expect(await walletBalance(A)).toBe(0);
  });

  test('gateway: a sandbox payment succeeds, leaves the wallet alone and activates the hours', async () => {
    await setWallet(A, 700);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A, { hours: 3, rate: 1000 }); // 3,000
    const res = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD, cardBrand: 'Visa Sandbox' });
    expect(res.status).toBe(200);
    expect(res.body.data.request.settlementOption).toBe('GATEWAY');
    expect(res.body.data.request.settlementStatus).toBe('Paid');

    const payment = await Payment.findOne({ extraHoursRequest: r._id });
    expect(payment.paymentMethod).toBe('GATEWAY');
    expect(payment.amount).toBe(3000);
    expect(payment.transactionReference).toMatch(/^PAY-GW-[0-9]+$/);
    expect(payment.gatewayMetadata.sandbox).toBe(true);
    expect(await walletBalance(A)).toBe(700); // the wallet is not charged for a card payment
    expect(await approvedHours(A)).toBe(hoursBefore + 3);
  });

  test('TC-165: gateway: no card number, CVV or password is stored anywhere', async () => {
    const r = await makeRequest(A);
    await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD, cvv: '123', password: 'secret' });

    const payment = await Payment.findOne({ extraHoursRequest: r._id }).lean();
    expect(payment.gatewayMetadata.cardLast4).toBe('4242');
    const stored = JSON.stringify([payment, await ExtraHoursRequest.findById(r._id).lean()]);
    expect(stored).not.toContain(FULL_TEST_CARD);
    expect(stored).not.toContain('secret');
    expect(Object.keys(payment).join(' ').toLowerCase()).not.toMatch(/cvv|cardnumber|password/);
  });

  test('TC-163: the hours are applied only after a successful payment', async () => {
    await setWallet(A, 0);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A);
    await pay(r._id, A.token, { paymentMethod: 'WALLET' }); // fails: no money
    expect(await approvedHours(A)).toBe(hoursBefore);
    await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    expect(await approvedHours(A)).toBe(hoursBefore + 4);
  });

  test('a valid payment method is required', async () => {
    const r = await makeRequest(A);
    expect((await pay(r._id, A.token, { paymentMethod: 'BITCOIN' })).status).toBe(400);
    expect((await pay(r._id, A.token, {})).status).toBe(400);
  });

  test('a request that is not approved cannot be paid', async () => {
    const r = await makeRequest(A, { status: 'PENDING', settlementStatus: null });
    const res = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    expect(res.status).toBe(400);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
  });

  test('TC-440: a student cannot pay for someone else\'s request', async () => {
    const r = await makeRequest(A);
    const res = await pay(r._id, B.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    expect(res.status).toBe(403);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
  });

  test('a login is required', async () => {
    const r = await makeRequest(A);
    const res = await request(app).post(`/api/extra-hours/${r._id}/pay`).send({ paymentMethod: 'WALLET' });
    expect(res.status).toBe(401);
  });

  // A form error is refused before the gateway is called: nothing is charged and the request is not marked Failed.
  const expectCardRefused = async (body, message) => {
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A);
    const res = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', testCardNumber: FULL_TEST_CARD, ...body });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
    expect(await approvedHours(A)).toBe(hoursBefore);
    expect((await ExtraHoursRequest.findById(r._id)).settlementStatus).toBe('Awaiting Payment Choice');
  };

  test('TC-491: gateway: a missing or badly formatted expiry date is refused', async () => {
    await expectCardRefused({ cvv: '123' }, /MM\/YY/);
    await expectCardRefused({ cvv: '123', expiry: '1228' }, /MM\/YY/);
    await expectCardRefused({ cvv: '123', expiry: '13/30' }, /month/i);
  });

  test('TC-492: gateway: an expiry date in the past is refused', async () => {
    const lastYear = String((new Date().getFullYear() - 1) % 100).padStart(2, '0');
    await expectCardRefused({ cvv: '123', expiry: `12/${lastYear}` }, /expired/i);
  });

  test('TC-492: gateway: a card expiring this month is still accepted', async () => {
    const now = new Date();
    const thisMonth = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getFullYear() % 100).padStart(2, '0')}`;
    const r = await makeRequest(A);
    const res = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', testCardNumber: FULL_TEST_CARD, expiry: thisMonth, cvv: '123' });
    expect(res.status).toBe(200);
  });

  test('TC-493: gateway: a CVV that is not exactly 3 digits is refused', async () => {
    const { expiry } = VALID_CARD;
    await expectCardRefused({ expiry }, /CVV/);
    await expectCardRefused({ expiry, cvv: '12' }, /CVV/);
    await expectCardRefused({ expiry, cvv: '1234' }, /CVV/);
    await expectCardRefused({ expiry, cvv: '12a' }, /CVV/);
  });

  test('TC-494: wallet: two payments sent at the same time charge the wallet once', async () => {
    await setWallet(A, 5000);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A, { hours: 2 }); // 1,600
    const results = await Promise.all([
      pay(r._id, A.token, { paymentMethod: 'WALLET' }),
      pay(r._id, A.token, { paymentMethod: 'WALLET' }),
    ]);
    expect(results.map((x) => x.status).sort()).toEqual([200, 400]);
    expect(await walletBalance(A)).toBe(3400);
    expect(await Payment.countDocuments({ extraHoursRequest: r._id })).toBe(1);
    const wallet = await Wallet.findOne({ student: A.user._id });
    expect(await WalletTransaction.countDocuments({ wallet: wallet._id, relatedRequest: `Extra Hours Payment: Request #${r._id}` })).toBe(1);
    expect(await approvedHours(A)).toBe(hoursBefore + 2);
  });

  test('TC-495: wallet: if any step fails, the debit and every other change are rolled back', async () => {
    await setWallet(A, 5000);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A, { hours: 2 });
    const wallet = await Wallet.findOne({ student: A.user._id });
    const txBefore = await WalletTransaction.countDocuments({ wallet: wallet._id });

    // Fail the payment record, the step after the debit and the ledger entry
    const spy = jest.spyOn(Payment, 'create').mockRejectedValueOnce(new Error('simulated database failure'));
    try {
      const res = await pay(r._id, A.token, { paymentMethod: 'WALLET' });
      expect(res.status).toBe(500);
    } finally {
      spy.mockRestore();
    }

    expect(await walletBalance(A)).toBe(5000);
    expect(await WalletTransaction.countDocuments({ wallet: wallet._id })).toBe(txBefore);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
    expect((await ExtraHoursRequest.findById(r._id)).settlementStatus).toBe('Awaiting Payment Choice');
    expect(await approvedHours(A)).toBe(hoursBefore);

    // Nothing is left half-done, so the same payment can be made again
    expect((await pay(r._id, A.token, { paymentMethod: 'WALLET' })).status).toBe(200);
    expect(await walletBalance(A)).toBe(3400);
  });
});

// ===========================================================================
// Req. 92: confirm deferral to the next installment
// ===========================================================================
describe('Req. 92: add the amount to the next university installment', () => {
  test('TC-166, TC-295: deferring creates an outstanding charge and activates the hours immediately', async () => {
    await setWallet(A, 900);
    const hoursBefore = await approvedHours(A);
    // Status is derived: no other requests, schedule still a draft
    await ExtraHoursRequest.deleteMany({ student: A.student._id });
    await ProcessedSchedule.updateMany({ student: A.student._id }, { scheduleStatus: 'Draft' });
    const r = await makeRequest(A);
    const res = await choose(r._id, A.token, 'INSTALLMENT');
    expect(res.status).toBe(200);
    expect(res.body.data.request.settlementOption).toBe('INSTALLMENT');
    expect(res.body.data.request.settlementStatus).toBe('Deferred to Next Installment');
    expect(res.body.data.request.isApplied).toBe(true);

    const charge = await DeferredCharge.findOne({ extraHoursRequest: r._id });
    expect(charge.status).toBe('OUTSTANDING');
    expect(charge.amount).toBe(3200);
    expect(charge.installmentReference).toMatch(/^DEF-INST-/);
    expect(await approvedHours(A)).toBe(hoursBefore + 4);
    expect((await Student.findById(A.student._id)).workflowStatus).toBe('Deferred to Next Installment');
  });

  test('TC-292, TC-296: the amount is not also charged to the wallet or the gateway', async () => {
    await setWallet(A, 900);
    const r = await makeRequest(A);
    await choose(r._id, A.token, 'INSTALLMENT');
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
    expect(await walletBalance(A)).toBe(900);
    const wallet = await Wallet.findOne({ student: A.user._id });
    expect(await WalletTransaction.countDocuments({ wallet: wallet._id })).toBe(0);
  });

  test('the deferred confirmation can then be viewed as a deferral, not a receipt', async () => {
    const r = await makeRequest(A);
    await choose(r._id, A.token, 'INSTALLMENT');
    const res = await document(r._id, A.token);
    expect(res.status).toBe(200);
    expect(res.body.data.isPaidReceipt).toBe(false);
  });

  test('confirming the deferral twice does not activate the hours twice', async () => {
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A);
    expect((await choose(r._id, A.token, 'INSTALLMENT')).status).toBe(200);
    const again = await choose(r._id, A.token, 'INSTALLMENT');
    expect(again.status).toBe(400);
    expect(again.body.message).toMatch(/already been deferred/i);
    expect(await approvedHours(A)).toBe(hoursBefore + 4);
    expect(await DeferredCharge.countDocuments({ extraHoursRequest: r._id })).toBe(1);
  });

  test('TC-296: a deferred request cannot also be paid (that would charge the amount twice)', async () => {
    await setWallet(A, 5000);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A);
    await choose(r._id, A.token, 'INSTALLMENT');

    const wallet = await pay(r._id, A.token, { paymentMethod: 'WALLET' });
    expect(wallet.status).toBe(400);
    expect(wallet.body.message).toMatch(/deferred/i);
    const card = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    expect(card.status).toBe(400);

    expect(await walletBalance(A)).toBe(5000);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
    expect((await ExtraHoursRequest.findById(r._id)).settlementStatus).toBe('Deferred to Next Installment');
    expect(await approvedHours(A)).toBe(hoursBefore + 4);
  });

  test('a deferred request cannot be switched back to "Pay now"', async () => {
    const r = await makeRequest(A);
    await choose(r._id, A.token, 'INSTALLMENT');
    expect((await choose(r._id, A.token, 'PAY_NOW')).status).toBe(400);
  });
});

// ===========================================================================
// Req. 93: retry a failed or cancelled gateway payment
// ===========================================================================
describe('Req. 93: retry a failed or cancelled gateway payment', () => {
  test.each([
    ['declined', '4000000000000002', /declined/i],
    ['insufficient funds', '4000000000000115', /insufficient funds/i],
    ['wrong security code', '4000000000000069', /security code|cvc/i],
    ['expired', '4000000000000010', /expired/i]
  ])('a %s card fails without charging anything', async (_label, card, message) => {
    await setWallet(A, 800);
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A);
    const res = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: card });
    expect(res.status).toBe(402);
    expect(res.body.message).toMatch(message);

    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
    expect(await walletBalance(A)).toBe(800);
    expect(await approvedHours(A)).toBe(hoursBefore);
    const after = await ExtraHoursRequest.findById(r._id);
    expect(after.settlementStatus).toBe('Failed'); // still open: retry or defer
    expect(after.isApplied).toBe(false);
  });

  test('TC-297, TC-167: a cancelled payment session charges nothing and says so', async () => {
    const r = await makeRequest(A);
    const res = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', cancelled: true });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/cancelled/i);
    expect(res.body.message).toMatch(/no charges/i);
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
  });

  test('TC-167: after a failure the student can retry with another card and succeed', async () => {
    const hoursBefore = await approvedHours(A);
    const r = await makeRequest(A);
    expect((await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: '4000000000000002' })).status).toBe(402);
    expect((await pay(r._id, A.token, { paymentMethod: 'GATEWAY', cancelled: true })).status).toBe(400);

    const retry = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    expect(retry.status).toBe(200);
    expect(retry.body.data.request.settlementStatus).toBe('Paid');
    expect(await approvedHours(A)).toBe(hoursBefore + 4);
    expect(await Payment.countDocuments({ extraHoursRequest: r._id })).toBe(1);
  });

  test('after a failure the student can switch to the next installment instead', async () => {
    const r = await makeRequest(A);
    await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: '4000000000000002' });
    const res = await choose(r._id, A.token, 'INSTALLMENT');
    expect(res.status).toBe(200);
    expect((await ExtraHoursRequest.findById(r._id)).settlementStatus).toBe('Deferred to Next Installment');
    expect(await Payment.findOne({ extraHoursRequest: r._id })).toBeNull();
  });

  test('a request that is already paid cannot be charged again by a retry', async () => {
    const r = await makeRequest(A);
    await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    const dup = await pay(r._id, A.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD });
    expect(dup.status).toBe(400);
    expect(dup.body.message).toMatch(/already been paid/i);
    expect(await Payment.countDocuments({ extraHoursRequest: r._id })).toBe(1);
  });
});

// ===========================================================================
// Req. 94: view and download the receipt or deferred-payment confirmation
// ===========================================================================
describe('Req. 94: receipt and deferred-payment confirmation', () => {
  let paidReq;
  let deferredReq;
  let unsettledReq;
  let refundedReq;

  beforeAll(async () => {
    await setWallet(A, 10000);
    paidReq = await makeRequest(A, { hours: 2 });
    await pay(paidReq._id, A.token, { paymentMethod: 'WALLET' });
    refundedReq = await makeRequest(A, { hours: 1 });
    await pay(refundedReq._id, A.token, { paymentMethod: 'WALLET' });
    await refund(refundedReq._id);
    deferredReq = await makeRequest(A);
    await choose(deferredReq._id, A.token, 'INSTALLMENT');
    unsettledReq = await makeRequest(A);
  });

  test('TC-168: a paid receipt shows the payment method and the transaction reference', async () => {
    const res = await document(paidReq._id, A.token);
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.type).toBe('PAID');
    expect(d.isPaidReceipt).toBe(true);
    expect(d.payment.paymentMethod).toBe('WALLET');
    expect(d.payment.transactionReference).toMatch(/^PAY-WALLET-/);
    expect(d.payment.amountPaid).toBe(1600);
    expect(d.itemizedCost.totalCost).toBe(1600);
    expect(d.student.studentId).toBe(A.studentId);
  });

  test('TC-169, TC-298: a deferred confirmation shows the installment, amount due and date, and is not a receipt', async () => {
    const res = await document(deferredReq._id, A.token);
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.type).toBe('DEFERRED');
    expect(d.isPaidReceipt).toBe(false);
    expect(d.documentTitle).toMatch(/deferred-payment confirmation/i);
    expect(d.documentTitle).not.toMatch(/receipt/i);
    expect(d.disclaimer).toMatch(/NOT a paid receipt/);
    expect(d.deferredCharge.installmentReference).toMatch(/^DEF-INST-/);
    expect(d.deferredCharge.amountDue).toBe(3200);
    expect(d.deferredCharge.confirmedAt).toBeTruthy();
    expect(d.deferredCharge.relatedInstallment).toBeTruthy();
  });

  test('a request that is neither paid nor deferred has no document', async () => {
    expect((await document(unsettledReq._id, A.token)).status).toBe(400);
    expect((await pdf(unsettledReq._id, A.token)).status).toBe(400);
  });

  test('another student cannot view or download the document', async () => {
    expect((await document(paidReq._id, B.token)).status).toBe(403);
    expect((await pdf(paidReq._id, B.token)).status).toBe(403);
    expect((await document(deferredReq._id, B.token)).status).toBe(403);
  });

  test('staff can view it, and an unknown request returns 404', async () => {
    expect((await document(paidReq._id, sign(coordinatorUser, 'COORDINATOR'))).status).toBe(200);
    expect((await document(paidReq._id, sign(advisorUser, 'ADVISOR'))).status).toBe(200);
    expect((await document(new mongoose.Types.ObjectId(), A.token)).status).toBe(404);
  });

  test('a login is required', async () => {
    expect((await request(app).get(`/api/extra-hours/${paidReq._id}/document`)).status).toBe(401);
    expect((await request(app).get(`/api/extra-hours/${paidReq._id}/document/pdf`)).status).toBe(401);
  });

  test('the receipt downloads as a PDF named after the transaction reference', async () => {
    const res = await pdf(paidReq._id, A.token);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="Payment_Receipt_PAY-WALLET-.*\.pdf"/);
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect(res.body.slice(0, 5).toString()).toBe('%PDF-');
    expect(res.body.length).toBeGreaterThan(1000);
  });

  test('the deferral downloads as a PDF that is not named like a receipt', async () => {
    const res = await pdf(deferredReq._id, A.token);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/filename="Deferred_Confirmation_DEF-INST-.*\.pdf"/);
    expect(res.headers['content-disposition']).not.toMatch(/Receipt/);
    expect(res.body.slice(0, 5).toString()).toBe('%PDF-');
  });

  test('a refunded request downloads its refund record by default', async () => {
    const res = await pdf(refundedReq._id, A.token);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/filename="Refund_Record_PAY-WALLET-.*\.pdf"/);
    expect(res.body.slice(0, 5).toString()).toBe('%PDF-');
    const asked = await pdf(refundedReq._id, A.token, '?document=refund');
    expect(asked.status).toBe(200);
    expect(asked.headers['content-disposition']).toMatch(/Refund_Record_/);
  });

  test('a refunded request still downloads the receipt of its original payment', async () => {
    const res = await pdf(refundedReq._id, A.token, '?document=receipt');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/filename="Payment_Receipt_PAY-WALLET-.*\.pdf"/);
    expect(res.body.slice(0, 5).toString()).toBe('%PDF-');
  });

  test('the document choice is only for refunded requests, and another student cannot download a refund record', async () => {
    expect((await pdf(paidReq._id, A.token, '?document=refund')).status).toBe(400);
    expect((await pdf(refundedReq._id, A.token, '?document=other')).status).toBe(400);
    expect((await pdf(refundedReq._id, B.token)).status).toBe(403);
  });
});

// ===========================================================================
// Req. 95: status and decision history
// ===========================================================================
describe('Req. 95: status and decision history of a request', () => {
  let awaiting;
  let paid;
  let deferred;
  let refunded;
  let withdrawn;

  beforeAll(async () => {
    await setWallet(A, 20000);
    // Submitted an hour ago, like a real petition: the timeline places the Coordinator decision between
    // submission and settlement, which needs a realistic gap between them.
    const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    awaiting = await makeRequest(A, { createdAt: anHourAgo });
    paid = await makeRequest(A, { hours: 2, createdAt: anHourAgo });
    await pay(paid._id, A.token, { paymentMethod: 'WALLET' });
    deferred = await makeRequest(A);
    await choose(deferred._id, A.token, 'INSTALLMENT');
    refunded = await makeRequest(A, { hours: 1 });
    await pay(refunded._id, A.token, { paymentMethod: 'WALLET' });
    await refund(refunded._id);
    withdrawn = await makeRequest(A, { status: 'PENDING', settlementStatus: null });
    await withdraw(withdrawn._id, sign(advisorUser, 'ADVISOR'), { reason: 'Not needed' });
  });

  test.each([
    ['awaiting a payment choice', () => awaiting, 'Awaiting Payment Choice'],
    ['paid', () => paid, 'Paid'],
    ['deferred', () => deferred, 'Deferred to Next Installment'],
    ['refunded', () => refunded, 'Refunded'],
    ['withdrawn', () => withdrawn, 'Cancelled']
  ])('a request that is %s shows the status "%s"', async (_label, get, expected) => {
    const res = await history(get()._id, A.token);
    expect(res.status).toBe(200);
    expect(res.body.data.currentStatus).toBe(expected);
  });

  test('TC-170: the Coordinator decision is shown', async () => {
    const { coordinatorDecision } = (await history(awaiting._id, A.token)).body.data;
    expect(coordinatorDecision.decision).toBe('APPROVED');
    expect(coordinatorDecision.responseNote).toBeTruthy();
  });

  test('TC-170: the timeline starts with the advisor\'s petition and is in time order', async () => {
    const { timeline } = (await history(paid._id, A.token)).body.data;
    expect(timeline[0].title).toBe('Overload Petition Submitted');
    const times = timeline.map((e) => new Date(e.timestamp).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  test('a settled request lists petition, decision, settlement and activation without repeats', async () => {
    const { timeline } = (await history(paid._id, A.token)).body.data;
    expect(timeline.length).toBe(4);
    const titles = timeline.map((e) => e.title);
    expect(new Set(titles).size).toBe(4);
    expect(titles[1]).toMatch(/Coordinator Decision/);
  });

  test('a paid request carries its payment details; a deferred one its deferral details', async () => {
    const p = (await history(paid._id, A.token)).body.data;
    expect(p.payment.transactionReference).toMatch(/^PAY-WALLET-/);
    expect(p.payment.paymentMethod).toBe('WALLET');
    expect(p.payment.status).toBe('COMPLETED');
    expect(p.deferredCharge).toBeNull();

    const d = (await history(deferred._id, A.token)).body.data;
    expect(d.deferredCharge.installmentReference).toMatch(/^DEF-INST-/);
    expect(d.deferredCharge.status).toBe('OUTSTANDING');
    expect(d.payment).toBeNull();
  });

  test('TC-299: another student cannot see it, but the advisor and the coordinator can', async () => {
    expect((await history(paid._id, B.token)).status).toBe(403);
    expect((await history(paid._id, sign(advisorUser, 'ADVISOR'))).status).toBe(200);
    expect((await history(paid._id, sign(coordinatorUser, 'COORDINATOR'))).status).toBe(200);
  });

  test('an unknown request returns 404 and a login is required', async () => {
    expect((await history(new mongoose.Types.ObjectId(), A.token)).status).toBe(404);
    expect((await request(app).get(`/api/extra-hours/${paid._id}/history`)).status).toBe(401);
  });
});

// ===========================================================================
// Req. 96: advisor withdraws a request before Coordinator approval
// ===========================================================================
describe('Req. 96: withdraw an extra-hours request before approval', () => {
  const advisorToken = () => sign(advisorUser, 'ADVISOR');
  const pending = () => makeRequest(A, { status: 'PENDING', settlementStatus: null, settlementOption: 'PENDING' });

  test('TC-171: a pending request is withdrawn and the reason is recorded', async () => {
    const r = await pending();
    const res = await withdraw(r._id, advisorToken(), { reason: 'Student dropped the course' });
    expect(res.status).toBe(200);

    const after = await ExtraHoursRequest.findById(r._id);
    expect(after.status).toBe('WITHDRAWN');
    const entry = after.decisionHistory[after.decisionHistory.length - 1];
    expect(entry.action).toBe('WITHDRAWN');
    expect(entry.note).toBe('Student dropped the course');
    expect(entry.actor.role).toBe('ADVISOR');
    expect(entry.timestamp).toBeTruthy();
  });

  test('a withdrawal without a reason still leaves a note', async () => {
    const r = await pending();
    await withdraw(r._id, advisorToken());
    const after = await ExtraHoursRequest.findById(r._id);
    expect(after.decisionHistory[after.decisionHistory.length - 1].note).toBeTruthy();
  });

  test('TC-171: the student is no longer blocked by the withdrawn request', async () => {
    await Student.updateOne(
      { _id: A.student._id },
      { workflowStatus: 'Pending Approval', blockingStep: 'Extra-hours request awaiting coordinator decision' }
    );
    await ExtraHoursRequest.deleteMany({ student: A.student._id });
    await ProcessedSchedule.updateMany({ student: A.student._id }, { scheduleStatus: 'Draft' });
    await DraftSchedule.updateOne(
      { student: A.student._id, term: 'Winter 2026' },
      { $setOnInsert: { courses: [], slots: [], status: 'Draft' } },
      { upsert: true }
    );
    const r = await pending();
    await withdraw(r._id, advisorToken(), { reason: 'Changed plan' });

    const student = await Student.findById(A.student._id);
    expect(student.workflowStatus).toBe('Draft');
    expect(student.blockingStep).toBe('None');
  });

  test.each([
    ['an approved request', { status: 'APPROVED' }, /approved/i],
    ['a rejected request', { status: 'REJECTED', settlementStatus: null }, /rejected/i],
    ['an already withdrawn request', { status: 'WITHDRAWN', settlementStatus: null }, /already been withdrawn/i],
    ['a cancelled request', { status: 'CANCELLED', settlementStatus: null }, /cancelled/i]
  ])('%s cannot be withdrawn', async (_label, over, message) => {
    const r = await makeRequest(A, { settlementStatus: null, ...over });
    const before = (await ExtraHoursRequest.findById(r._id)).status;
    const res = await withdraw(r._id, advisorToken(), { reason: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    expect((await ExtraHoursRequest.findById(r._id)).status).toBe(before);
  });

  test.each([
    ['a paid request', { settlementStatus: 'Paid', settlementOption: 'WALLET' }],
    ['a deferred request', { settlementStatus: 'Deferred to Next Installment', settlementOption: 'INSTALLMENT' }]
  ])('%s cannot be withdrawn, even if its status were pending', async (_label, over) => {
    const r = await makeRequest(A, { status: 'PENDING', ...over });
    const res = await withdraw(r._id, advisorToken(), { reason: 'x' });
    expect(res.status).toBe(400);
    expect((await ExtraHoursRequest.findById(r._id)).status).toBe('PENDING');
  });

  test('TC-441: another advisor cannot withdraw it', async () => {
    const r = await pending();
    const outsider = otherAdvisorUser ? sign(otherAdvisorUser, 'ADVISOR') : sign(B.user, 'ADVISOR'); // no advisor profile
    const res = await withdraw(r._id, outsider, { reason: 'x' });
    expect(res.status).toBe(403);
    expect((await ExtraHoursRequest.findById(r._id)).status).toBe('PENDING');
  });

  test('students and coordinators cannot withdraw', async () => {
    const r = await pending();
    expect((await withdraw(r._id, A.token, { reason: 'x' })).status).toBe(403);
    expect((await withdraw(r._id, sign(coordinatorUser, 'COORDINATOR'), { reason: 'x' })).status).toBe(403);
  });

  test('an unknown request returns 404 and a login is required', async () => {
    expect((await withdraw(new mongoose.Types.ObjectId(), advisorToken(), {})).status).toBe(404);
    const r = await pending();
    expect((await request(app).put(`/api/extra-hours/${r._id}/withdraw`).send({})).status).toBe(401);
  });

  test('a withdrawn request shows as cancelled in the status history', async () => {
    const r = await pending();
    await withdraw(r._id, advisorToken(), { reason: 'Not needed' });
    const res = await history(r._id, A.token);
    expect(res.body.data.currentStatus).toBe('Cancelled');
  });
});

// ===========================================================================
// Req. 97: my extra-hours payment and deferred-charge history
// ===========================================================================
describe('Req. 97: payment and deferred-charge history with settlement option and status', () => {
  let walletPaid;
  let gatewayPaid;
  let deferredReq;
  let refundedReq;
  let awaitingReq;
  let records;

  const byId = (id) => records.find((r) => String(r._id) === String(id));

  beforeAll(async () => {
    await setWallet(C, 20000);
    walletPaid = await makeRequest(C, { hours: 2 });
    await pay(walletPaid._id, C.token, { paymentMethod: 'WALLET' });
    gatewayPaid = await makeRequest(C, { hours: 3, rate: 1000 });
    await pay(gatewayPaid._id, C.token, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: FULL_TEST_CARD, cardBrand: 'Visa Sandbox' });
    deferredReq = await makeRequest(C);
    await choose(deferredReq._id, C.token, 'INSTALLMENT');
    refundedReq = await makeRequest(C, { hours: 1 });
    await pay(refundedReq._id, C.token, { paymentMethod: 'WALLET' });
    await refund(refundedReq._id);
    awaitingReq = await makeRequest(C);

    const res = await request(app).get('/api/extra-hours/my/settlements').set(auth(C.token));
    expect(res.status).toBe(200);
    records = res.body.data;
  });

  test('TC-173, TC-302: every record of mine is listed', () => {
    [walletPaid, gatewayPaid, deferredReq, refundedReq, awaitingReq].forEach((r) => expect(byId(r._id)).toBeDefined());
  });

  test('TC-173: a wallet payment shows its option and the Paid status', () => {
    const r = byId(walletPaid._id);
    expect(r.settlementOption).toBe('WALLET');
    expect(r.settlementOptionLabel).toBe('Student Digital Wallet');
    expect(r.settlementStatus).toBe('Paid');
    expect(r.settlementStatusLabel).toBe('Paid');
    expect(r.reference).toMatch(/^PAY-WALLET-/);
    expect(r.amount).toBe(1600);
    expect(r.canViewReceipt).toBe(true);
    expect(r.canViewVoucher).toBe(false);
    // a wallet payment has no card: nothing about a card may appear
    expect(r.cardDetails?.cardLast4).toBeUndefined();
    expect(r.cardDetails?.cardBrand).toBeUndefined();
  });

  test('a gateway payment shows its option, the Paid status and only the last four card digits', () => {
    const r = byId(gatewayPaid._id);
    expect(r.settlementOption).toBe('GATEWAY');
    expect(r.settlementOptionLabel).toBe('Card');
    expect(r.settlementStatusLabel).toBe('Paid');
    expect(r.amount).toBe(3000);
    expect(r.cardDetails).toEqual({ cardBrand: 'Visa Sandbox', cardLast4: '4242' });
    expect(JSON.stringify(r)).not.toContain(FULL_TEST_CARD);
  });

  test('a deferral shows the next installment option, its status and the deferral reference', () => {
    const r = byId(deferredReq._id);
    expect(r.settlementOption).toBe('INSTALLMENT');
    expect(r.settlementOptionLabel).toBe('Next University Installment');
    expect(r.settlementStatus).toBe('Deferred to Next Installment');
    expect(r.settlementStatusLabel).toBe('Deferred to Next Installment');
    expect(r.reference).toMatch(/^DEF-INST-/);
    expect(r.amount).toBe(3200);
    expect(r.canViewVoucher).toBe(true);
    expect(r.canViewReceipt).toBe(false);
  });

  test('TC-173: a refunded payment shows Refunded and keeps its refund history', () => {
    const r = byId(refundedReq._id);
    expect(r.settlementStatus).toBe('Refunded');
    expect(r.settlementStatusLabel).toBe('Refunded');
    expect(r.refundHistory.length).toBe(1);
    expect(r.refundHistory[0].type).toBe('WALLET_REFUND');
  });

  test('an approved request without a choice shows no option yet and "Awaiting Choice"', () => {
    const r = byId(awaitingReq._id);
    expect(r.settlementOptionLabel).toBe('Not Selected');
    expect(r.settlementStatusLabel).toBe('Awaiting Payment Choice');
    expect(r.canViewReceipt).toBe(false);
    expect(r.canViewVoucher).toBe(false);
  });

  test('each record carries term, hours, courses and a settlement date', () => {
    records.forEach((r) => {
      expect(r.termName).toBeTruthy();
      expect(r.requestedCreditHours).toBeGreaterThan(0);
      expect(Array.isArray(r.courses)).toBe(true);
      expect(r.currency).toBe('EGP');
      expect(new Date(r.settledAt).toString()).not.toBe('Invalid Date');
    });
  });

  test('the newest settlement comes first', () => {
    const times = records.map((r) => new Date(r.settledAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  test('I only see my own records', async () => {
    const res = await request(app).get('/api/extra-hours/my/settlements').set(auth(B.token));
    expect(res.status).toBe(200);
    const mine = new Set(records.map((r) => String(r._id)));
    res.body.data.forEach((r) => expect(mine.has(String(r._id))).toBe(false));
  });

  test('only students can open it, and a login is required', async () => {
    expect((await request(app).get('/api/extra-hours/my/settlements').set(auth(sign(advisorUser, 'ADVISOR')))).status).toBe(403);
    expect((await request(app).get('/api/extra-hours/my/settlements').set(auth(sign(coordinatorUser, 'COORDINATOR')))).status).toBe(403);
    expect((await request(app).get('/api/extra-hours/my/settlements')).status).toBe(401);
  });
});
