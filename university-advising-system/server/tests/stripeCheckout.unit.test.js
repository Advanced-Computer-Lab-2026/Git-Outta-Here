/**
 * Requirements 91 and 93: paying an approved extra-hours request through Stripe Checkout (test mode).
 * Unit tests: Stripe, the database and notifications are all replaced with fakes, so these tests
 * need no Stripe key, no internet and no MongoDB.
 *
 *   cd server && npx jest tests/stripeCheckout.unit.test.js
 */

// A fake Stripe library: records what our code asks Stripe for and returns what each test sets up
const mockStripe = {
  checkout: {
    sessions: {
      create: jest.fn(),
      retrieve: jest.fn()
    }
  }
};
jest.mock('stripe', () => jest.fn(() => mockStripe));

// Notifications and advising sync are not under test here
jest.mock('../services/notificationService', () => ({ notifyStudent: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../services/advisingService', () => ({
  refreshWorkflowStatus: jest.fn().mockResolvedValue(undefined),
  syncPurchasedCourses: jest.fn().mockResolvedValue({ added: [] })
}));

const mongoose = require('mongoose');
const controller = require('../controllers/extraHoursController');
const Student = require('../models/Student');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Payment = require('../models/Payment');
const advisingService = require('../services/advisingService');
const notificationService = require('../services/notificationService');

const oid = () => new mongoose.Types.ObjectId();

// A minimal Express response that remembers the status code and JSON body
function mockRes() {
  const res = {};
  res.status = jest.fn((code) => { res.statusCode = code; return res; });
  res.json = jest.fn((body) => { res.body = body; return res; });
  return res;
}

function makeStudent() {
  return { _id: oid(), user: oid(), approvedExtraHours: 0, blockingStep: 'Awaiting payment', save: jest.fn().mockResolvedValue(true) };
}

function makeRequest(student, extra = {}) {
  return {
    _id: oid(),
    student: student._id,
    status: 'APPROVED',
    settlementStatus: 'Awaiting Payment Choice',
    requestedCreditHours: 4,
    itemizedCost: { totalCost: 3200 },
    save: jest.fn().mockResolvedValue(true),
    ...extra
  };
}

function paidSession(request) {
  return {
    id: 'cs_test_123',
    livemode: false,
    payment_status: 'paid',
    metadata: { requestId: String(request._id) },
    payment_intent: {
      id: 'pi_test_456',
      latest_charge: { payment_method_details: { card: { brand: 'visa', last4: '4242' } } }
    }
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_unit_tests';
  process.env.CLIENT_URL = 'http://localhost:5173';
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('createCheckoutSession (Req. 91: open Stripe Checkout)', () => {
  test('creates a Stripe page for the approved amount and returns its link', async () => {
    const student = makeStudent();
    const request = makeRequest(student);
    jest.spyOn(Student, 'findOne').mockResolvedValue(student);
    jest.spyOn(ExtraHoursRequest, 'findById').mockResolvedValue(request);
    mockStripe.checkout.sessions.create.mockResolvedValue({ id: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123' });

    const res = mockRes();
    await controller.createCheckoutSession({ params: { id: String(request._id) }, user: { id: String(student.user) } }, res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.data.url).toBe('https://checkout.stripe.com/c/pay/cs_test_123');

    const args = mockStripe.checkout.sessions.create.mock.calls[0][0];
    expect(args.mode).toBe('payment');
    expect(args.line_items[0].price_data.currency).toBe('egp');
    expect(args.line_items[0].price_data.unit_amount).toBe(320000); // EGP 3,200 in piastres
    expect(args.metadata.requestId).toBe(String(request._id));
    expect(args.success_url).toContain('/student/transactions?stripe_session={CHECKOUT_SESSION_ID}');
    expect(args.cancel_url).toContain(`/student/awaiting-payments/${request._id}?step=pay&stripe_cancelled=1`); // Req. 93: the student comes back and can retry
  });

  test('refuses a request that was deferred to the next installment (Req. 92)', async () => {
    const student = makeStudent();
    const request = makeRequest(student, { settlementStatus: 'Deferred to Next Installment' });
    jest.spyOn(Student, 'findOne').mockResolvedValue(student);
    jest.spyOn(ExtraHoursRequest, 'findById').mockResolvedValue(request);

    const res = mockRes();
    await controller.createCheckoutSession({ params: { id: String(request._id) }, user: { id: String(student.user) } }, res, jest.fn());

    expect(res.statusCode).toBe(400);
    expect(mockStripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  test('refuses a request the student does not own', async () => {
    const student = makeStudent();
    const request = makeRequest(makeStudent());
    jest.spyOn(Student, 'findOne').mockResolvedValue(student);
    jest.spyOn(ExtraHoursRequest, 'findById').mockResolvedValue(request);

    const res = mockRes();
    await controller.createCheckoutSession({ params: { id: String(request._id) }, user: { id: String(student.user) } }, res, jest.fn());

    expect(res.statusCode).toBe(403);
    expect(mockStripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  test('says the gateway is not configured when there is no Stripe key', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const res = mockRes();
    await controller.createCheckoutSession({ params: { id: String(oid()) }, user: { id: String(oid()) } }, res, jest.fn());

    expect(res.statusCode).toBe(503);
  });
});

describe('confirmCheckoutSession (Req. 91: record the payment once Stripe confirms it)', () => {
  test('a paid session records the payment, marks the request paid and activates the hours', async () => {
    const student = makeStudent();
    const request = makeRequest(student);
    mockStripe.checkout.sessions.retrieve.mockResolvedValue(paidSession(request));
    jest.spyOn(Payment, 'findOne').mockResolvedValue(null);
    jest.spyOn(Student, 'findOne').mockResolvedValue(student);
    jest.spyOn(ExtraHoursRequest, 'findById').mockResolvedValue(request);
    const create = jest.spyOn(Payment, 'create').mockImplementation(async (doc) => ({ _id: oid(), ...doc }));

    const res = mockRes();
    await controller.confirmCheckoutSession({ params: { sessionId: 'cs_test_123' }, user: { id: String(student.user) } }, res, jest.fn());

    expect(res.statusCode).toBe(200);
    const saved = create.mock.calls[0][0];
    expect(saved.paymentMethod).toBe('GATEWAY');
    expect(saved.amount).toBe(3200);
    expect(saved.transactionReference).toBe('pi_test_456');
    expect(saved.gatewayMetadata.provider).toBe('Stripe (test mode)');
    expect(saved.gatewayMetadata.checkoutSessionId).toBe('cs_test_123');
    expect(saved.gatewayMetadata.cardLast4).toBe('4242');
    // only the last four digits are stored: no full card number or CVC field exists
    expect(JSON.stringify(saved)).not.toMatch(/4242424242424242|cvc|cvv/i);

    expect(request.settlementStatus).toBe('Paid');
    expect(request.settlementOption).toBe('GATEWAY');
    expect(request.isApplied).toBe(true);
    expect(student.approvedExtraHours).toBe(4);
    expect(advisingService.refreshWorkflowStatus).toHaveBeenCalledWith(student);
    expect(advisingService.syncPurchasedCourses).toHaveBeenCalledWith(student._id, request.term);
    expect(notificationService.notifyStudent).toHaveBeenCalledTimes(1);
  });

  test('an unpaid session records nothing and tells the student to try again (Req. 93)', async () => {
    const student = makeStudent();
    const request = makeRequest(student);
    mockStripe.checkout.sessions.retrieve.mockResolvedValue({ ...paidSession(request), payment_status: 'unpaid' });
    jest.spyOn(Payment, 'findOne').mockResolvedValue(null);
    jest.spyOn(Student, 'findOne').mockResolvedValue(student);
    jest.spyOn(ExtraHoursRequest, 'findById').mockResolvedValue(request);
    const create = jest.spyOn(Payment, 'create');

    const res = mockRes();
    await controller.confirmCheckoutSession({ params: { sessionId: 'cs_test_123' }, user: { id: String(student.user) } }, res, jest.fn());

    expect(res.statusCode).toBe(402);
    expect(create).not.toHaveBeenCalled();
    expect(request.settlementStatus).toBe('Awaiting Payment Choice');
  });

  test('confirming the same session twice does not pay twice', async () => {
    const student = makeStudent();
    const request = makeRequest(student, { settlementStatus: 'Paid' });
    const existing = { _id: oid(), transactionReference: 'pi_test_456' };
    mockStripe.checkout.sessions.retrieve.mockResolvedValue(paidSession(request));
    jest.spyOn(Payment, 'findOne').mockResolvedValue(existing);
    jest.spyOn(ExtraHoursRequest, 'findById').mockResolvedValue(request);
    const create = jest.spyOn(Payment, 'create');

    const res = mockRes();
    await controller.confirmCheckoutSession({ params: { sessionId: 'cs_test_123' }, user: { id: String(student.user) } }, res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.data.payment).toBe(existing);
    expect(create).not.toHaveBeenCalled();
  });
});
