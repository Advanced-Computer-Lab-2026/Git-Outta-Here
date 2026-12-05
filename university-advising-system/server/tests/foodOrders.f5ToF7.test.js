// Requirements F-6, F-7, F-8 — cancel a placed food order; track active order; view order history.
// Plus F-6 (chef side) — incoming orders, status transitions, reject + refund.
// Integration tests: real MongoDB, real HTTP via supertest, mocked Socket.IO and mocked Stripe.
// Run from server/: npx jest tests/foodOrders.f6ToF8.test.js --testTimeout=15000 --verbose
//
// Setup mirrors foodOrders.f1ToF5.test.js:
//   - existing seeded ADMINISTRATOR + ADVISOR users are reused (never created fresh)
//   - two test-scoped CHEF users are created in beforeAll and deleted in afterAll
//   - beforeAll sweeps any data left behind by a previous crashed run of this file
//   - every outlet and order created during a test is tracked and deleted in afterEach
//   - activeUser is swapped per test to simulate different signed-in users
//   - Stripe is mocked so the STRIPE cancel/reject paths are exercised without the real API

// ─── Stripe mock (hoisted by Jest; must be at the top) ─────────────────────
const mockRefundCreate = jest.fn();
jest.mock('stripe', () => jest.fn(() => ({
  refunds: { create: mockRefundCreate },
})));
// ────────────────────────────────────────────────────────────────────────────

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const config = require('../config/env');
const { hashPassword } = require('../utils/password');

const User = require('../models/User');
const FoodOutlet = require('../models/FoodOutlet');
const FoodOrder = require('../models/FoodOrder');
const foodOrderController = require('../controllers/foodOrderController');
const errorHandler = require('../middleware/errorMiddleware');

jest.mock('../socket', () => ({
  emitToUser: jest.fn(() => true),
}));

// ─── Test app: only the routes this file exercises ─────────────────────────
function createTestApp(getCurrentUser) {
  const app = express();
  app.use(express.json());

  const protect = (req, res, next) => {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    req.user = { id: String(user._id), role: user.role, fullName: user.fullName };
    next();
  };

  const authorize = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    next();
  };

  // F-6 (advisor): cancel
  app.post(
    '/api/food-orders/:id/cancel',
    protect,
    authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'),
    foodOrderController.cancelOrder
  );

  // F-7: track active
  app.get(
    '/api/food-orders/active',
    protect,
    authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'),
    foodOrderController.getActiveOrder
  );

  // F-8: history
  app.get(
    '/api/food-orders/history',
    protect,
    authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'),
    foodOrderController.getOrderHistory
  );

  // F-6 (chef): incoming + status
  app.get(
    '/api/food-orders/chef/orders',
    protect,
    authorize('CHEF'),
    foodOrderController.getIncomingOrders
  );
  app.patch(
    '/api/food-orders/chef/orders/:id/status',
    protect,
    authorize('CHEF'),
    foodOrderController.updateOrderStatus
  );

  // Fixture routes: tests use these to build outlets/menu items/orders.
  app.post(
    '/api/food-orders/outlets',
    protect,
    authorize('ADMINISTRATOR'),
    foodOrderController.createOutlet
  );
  app.post(
    '/api/food-orders/chef/menu',
    protect,
    authorize('CHEF'),
    foodOrderController.addMenuItem
  );
  app.post(
    '/api/food-orders',
    protect,
    authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'),
    foodOrderController.createOrder
  );

  app.use(errorHandler);
  return app;
}

// ─── Test suite ────────────────────────────────────────────────────────────
describe('Mini Talabat — Requirements F-6 to F-8 (Cancel, Track, History, Chef)', () => {
  let app;
  let activeUser;

  let adminUser;
  let advisorUser;
  let otherAdvisorUser;
  let chefUser;
  let otherChefUser;

  const createdOutletIds = [];
  const createdOrderIds = [];

  const TEST_CHEF_EMAIL = 'test.chef.cancel@guc.edu.eg';
  const OTHER_CHEF_EMAIL = 'test.chef.other@guc.edu.eg';

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI, {
        family: 4,
        serverSelectionTimeoutMS: 20000,
      });
    }

    // Sweep orders whose outlet is a leftover test outlet from a prior crashed run
    const testOutlets = await FoodOutlet.find({
      name: /^(Test Cancel Cafe|Test Chef Orders Cafe)/,
    }).select('_id').lean();
    if (testOutlets.length) {
      const testOutletIds = testOutlets.map((o) => o._id);
      await FoodOrder.deleteMany({ outlet: { $in: testOutletIds } });
      await FoodOutlet.deleteMany({ _id: { $in: testOutletIds } });
    }

    // Sweep stale test users
    await User.deleteMany({ email: { $in: [TEST_CHEF_EMAIL, OTHER_CHEF_EMAIL] } });
    await User.deleteMany({ email: /^other\.advisor\.cancel\./ });

    adminUser = await User.findOne({ role: 'ADMINISTRATOR', status: 'ACTIVE' });
    advisorUser = await User.findOne({ role: 'ADVISOR', status: 'ACTIVE' });
    if (!adminUser) throw new Error('No existing ADMINISTRATOR found. Run `node seed/seed.js` first.');
    if (!advisorUser) throw new Error('No existing ADVISOR found. Run `node seed/seed.js` first.');

    chefUser = await User.create({
      fullName: 'Test Chef Cancel',
      email: TEST_CHEF_EMAIL,
      password: await hashPassword('Password123!'),
      role: 'CHEF',
      status: 'ACTIVE',
    });

    otherChefUser = await User.create({
      fullName: 'Test Chef Other',
      email: OTHER_CHEF_EMAIL,
      password: await hashPassword('Password123!'),
      role: 'CHEF',
      status: 'ACTIVE',
    });

    otherAdvisorUser = await User.create({
      fullName: 'Other Test Advisor',
      email: `other.advisor.cancel.${Date.now()}@guc.edu.eg`,
      password: await hashPassword('Advisor@123'),
      role: 'ADVISOR',
      status: 'ACTIVE',
    });

    app = createTestApp(() => activeUser);
  }, 60000);

  afterEach(async () => {
    const orderIds = createdOrderIds.filter(Boolean);
    const outletIds = createdOutletIds.filter(Boolean);
    if (orderIds.length) await FoodOrder.deleteMany({ _id: { $in: orderIds } });
    if (outletIds.length) await FoodOutlet.deleteMany({ _id: { $in: outletIds } });
    createdOrderIds.length = 0;
    createdOutletIds.length = 0;
    jest.clearAllMocks();
    delete process.env.STRIPE_SECRET_KEY;
    mockRefundCreate.mockReset();
  });

  afterAll(async () => {
    const testOutlets = await FoodOutlet.find({
      name: /^(Test Cancel Cafe|Test Chef Orders Cafe)/,
    }).select('_id').lean();
    if (testOutlets.length) {
      const testOutletIds = testOutlets.map((o) => o._id);
      await FoodOrder.deleteMany({ outlet: { $in: testOutletIds } });
      await FoodOutlet.deleteMany({ _id: { $in: testOutletIds } });
    }
    await User.deleteMany({ email: { $in: [TEST_CHEF_EMAIL, OTHER_CHEF_EMAIL] } });
    if (otherAdvisorUser) await User.deleteOne({ _id: otherAdvisorUser._id });
    await mongoose.disconnect({ force: true });
  }, 30000);

  // ── Advisor-side fixture helpers ────────────────────────────────────────
  async function createOutletAndItem() {
    activeUser = adminUser;
    const outletRes = await request(app).post('/api/food-orders/outlets').send({
      name: `Test Cancel Cafe ${Date.now()}`,
      location: 'Building C - Test',
      isOpen: true,
      supportsDelivery: true,
      chefUserId: chefUser._id,
    });
    if (outletRes.status !== 201) {
      throw new Error(`createOutlet failed (${outletRes.status}): ${JSON.stringify(outletRes.body)}`);
    }
    const outletId = outletRes.body.data._id;
    createdOutletIds.push(outletId);

    activeUser = chefUser;
    const itemRes = await request(app).post('/api/food-orders/chef/menu').send({
      name: 'Test Sandwich',
      category: 'SANDWICHES',
      price: 100,
      isAvailable: true,
    });
    if (itemRes.status !== 201) {
      throw new Error(`addMenuItem failed (${itemRes.status}): ${JSON.stringify(itemRes.body)}`);
    }
    const itemId = itemRes.body.data[0]._id;

    return { outletId, itemId };
  }

  async function placeCashOrder(ownerUser, outletId, itemId) {
    activeUser = ownerUser;
    const res = await request(app).post('/api/food-orders').send({
      outletId,
      items: [{ menuItemId: itemId, quantity: 1 }],
      fulfillmentType: 'PICKUP',
      paymentMethod: 'CASH',
    });
    if (res.status !== 201) {
      throw new Error(`createOrder (CASH) failed (${res.status}): ${JSON.stringify(res.body)}`);
    }
    createdOrderIds.push(res.body.data.order._id);
    return res.body.data.order;
  }

  async function placeGatewayOrder(ownerUser, outletId, itemId) {
    activeUser = ownerUser;
    const res = await request(app).post('/api/food-orders').send({
      outletId,
      items: [{ menuItemId: itemId, quantity: 1 }],
      fulfillmentType: 'PICKUP',
      paymentMethod: 'GATEWAY',
      testCardNumber: '4242424242424242',
      expiry: '12/29',
      cvv: '123',
    });
    if (res.status !== 201) {
      throw new Error(`createOrder (GATEWAY) failed (${res.status}): ${JSON.stringify(res.body)}`);
    }
    createdOrderIds.push(res.body.data.order._id);
    return res.body.data.order;
  }

  // A STRIPE-paid order is created directly in the DB — it mirrors what
  // confirmOrderCheckoutSession leaves behind after a successful Checkout.
  async function placePaidStripeOrder(ownerUser, outletId, itemId, { paymentIntentId = 'pi_test_abc123' } = {}) {
    const order = await FoodOrder.create({
      customer: ownerUser._id,
      outlet: outletId,
      items: [{
        menuItemId: itemId,
        name: 'Test Sandwich',
        price: 100,
        quantity: 1,
        subtotal: 100,
      }],
      fulfillmentType: 'PICKUP',
      deliveryLocation: 'Building C - Test',
      totalAmount: 100,
      paymentMethod: 'STRIPE',
      paymentStatus: 'PAID',
      stripePaymentIntentId: paymentIntentId,
      cardLast4: '4242',
      cardBrand: 'Visa (Stripe test)',
      paidAt: new Date(),
      status: 'PLACED',
      statusHistory: [{
        status: 'PLACED',
        updatedBy: ownerUser._id,
        note: 'Payment received through Stripe',
      }],
    });
    createdOrderIds.push(order._id);
    return order.toObject();
  }

  // =======================================================================
  // F-6 (advisor): Cancel a PLACED order (CASH, GATEWAY, STRIPE) + guards
  // =======================================================================
  describe('F-6 (advisor): Cancel a PLACED food order', () => {
    test('advisor cancels their own PLACED CASH order (no refund needed)', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);

      activeUser = advisorUser;
      const res = await request(app)
        .post(`/api/food-orders/${order._id}/cancel`)
        .send({ reason: 'Changed my mind' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.cancellationReason).toBe('Changed my mind');
      expect(res.body.data.paymentStatus).toBe('PENDING');
      expect(res.body.data.statusHistory.some((h) => h.note.includes('Cancelled by ADVISOR'))).toBe(true);
      expect(res.body.data.statusHistory.some((h) => /No refund needed|refund/i.test(h.note))).toBe(true);
      expect(mockRefundCreate).not.toHaveBeenCalled();
    });

    test('advisor cancels their own PLACED GATEWAY order → paymentStatus REFUNDED, no Stripe call', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeGatewayOrder(advisorUser, outletId, itemId);

      expect(order.paymentStatus).toBe('PAID');
      expect(order.paymentMethod).toBe('GATEWAY');

      activeUser = advisorUser;
      const res = await request(app)
        .post(`/api/food-orders/${order._id}/cancel`)
        .send({ reason: 'Gateway refund test' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.paymentStatus).toBe('REFUNDED');
      expect(mockRefundCreate).not.toHaveBeenCalled();
    });

    test('advisor cancels their own PLACED STRIPE order → refunds the real payment intent', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placePaidStripeOrder(advisorUser, outletId, itemId, {
        paymentIntentId: 'pi_test_abc123',
      });

      process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_tests';
      mockRefundCreate.mockResolvedValue({ id: 're_test_1', status: 'succeeded' });

      activeUser = advisorUser;
      const res = await request(app)
        .post(`/api/food-orders/${order._id}/cancel`)
        .send({ reason: 'Stripe refund test' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.paymentStatus).toBe('REFUNDED');
      expect(mockRefundCreate).toHaveBeenCalledTimes(1);
      expect(mockRefundCreate).toHaveBeenCalledWith({ payment_intent: 'pi_test_abc123' });
    });

    test('STRIPE cancel still cancels and records the failure when Stripe rejects the refund', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placePaidStripeOrder(advisorUser, outletId, itemId, {
        paymentIntentId: 'pi_test_abc123',
      });

      process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_tests';
      mockRefundCreate.mockRejectedValue(new Error('No such payment_intent'));

      activeUser = advisorUser;
      const res = await request(app)
        .post(`/api/food-orders/${order._id}/cancel`)
        .send({ reason: 'Stripe refund fail test' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.paymentStatus).toBe('PAID');
      expect(res.body.data.statusHistory.some((h) => /Stripe refund failed/i.test(h.note))).toBe(true);
    });

    test('STRIPE cancel with no payment intent still cancels and records why', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placePaidStripeOrder(advisorUser, outletId, itemId, {
        paymentIntentId: 'pi_will_be_unset',
      });
      await FoodOrder.updateOne({ _id: order._id }, { $unset: { stripePaymentIntentId: 1 } });

      activeUser = advisorUser;
      const res = await request(app)
        .post(`/api/food-orders/${order._id}/cancel`)
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.paymentStatus).toBe('PAID');
      expect(mockRefundCreate).not.toHaveBeenCalled();
    });

    test('blocks cancelling a RECEIVED order with 409', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: order._id }, { status: 'RECEIVED' });

      activeUser = advisorUser;
      const res = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/Only PLACED orders/);
    });

    test('blocks cancelling a PREPARING order with 409', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: order._id }, { status: 'PREPARING' });

      activeUser = advisorUser;
      const res = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(res.status).toBe(409);
    });

    test('blocks cancelling a READY_FOR_PICKUP order with 409', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: order._id }, { status: 'READY_FOR_PICKUP' });

      activeUser = advisorUser;
      const res = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(res.status).toBe(409);
    });

    test('another advisor cannot cancel my order (403)', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);

      activeUser = otherAdvisorUser;
      const res = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/your own food orders/);
    });

    test('a CHEF cannot cancel an order (403)', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);

      activeUser = chefUser;
      const res = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(res.status).toBe(403);
    });

    test('double-cancel is blocked (409)', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);

      activeUser = advisorUser;
      const first = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(first.status).toBe(200);

      const second = await request(app).post(`/api/food-orders/${order._id}/cancel`).send({});
      expect(second.status).toBe(409);
    });

    test('returns 400 for a malformed id and 404 for an unknown id', async () => {
      activeUser = advisorUser;

      const badId = await request(app).post('/api/food-orders/not-an-id/cancel').send({});
      expect(badId.status).toBe(400);
      expect(badId.body.message).toMatch(/Invalid order id/);

      const missing = await request(app)
        .post('/api/food-orders/000000000000000000000000/cancel')
        .send({});
      expect(missing.status).toBe(404);
      expect(missing.body.message).toMatch(/not found/i);
    });

    test('returns 401 when there is no authenticated user', async () => {
      activeUser = null;
      const res = await request(app)
        .post('/api/food-orders/000000000000000000000000/cancel')
        .send({});
      expect(res.status).toBe(401);
    });
  });

  // =======================================================================
  // F-7: Track active order
  // =======================================================================
  describe('F-7: Track active food order', () => {
    test('returns null when the advisor has no in-flight order', async () => {
      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/active');
      expect(res.status).toBe(200);
      expect(res.body.data.activeOrder).toBeNull();
    });

    test('returns the latest PLACED order with items, outlet, fulfillment type, payment method', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/active');

      expect(res.status).toBe(200);
      const active = res.body.data.activeOrder;
      expect(active).not.toBeNull();
      expect(String(active._id)).toBe(String(order._id));
      expect(active.status).toBe('PLACED');
      expect(active.fulfillmentType).toBe('PICKUP');
      expect(active.paymentMethod).toBe('CASH');
      expect(active.items).toHaveLength(1);
      expect(active.items[0].name).toBe('Test Sandwich');
      expect(active.outlet).toBeTruthy();
      expect(active.outlet.name).toMatch(/Test Cancel Cafe/);
      expect(active.estimatedReadyAt).toBeNull();
    });

    test('returns a PREPARING order with estimatedReadyAt populated', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);
      const readyAt = new Date(Date.now() + 12 * 60 * 1000);
      await FoodOrder.updateOne(
        { _id: order._id },
        { status: 'PREPARING', estimatedMinutes: 12, estimatedReadyAt: readyAt }
      );

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/active');
      const active = res.body.data.activeOrder;
      expect(active.status).toBe('PREPARING');
      expect(active.estimatedMinutes).toBe(12);
      expect(new Date(active.estimatedReadyAt).getTime()).toBe(readyAt.getTime());
    });

    test("does not leak another advisor's order", async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const otherOrder = await placeCashOrder(otherAdvisorUser, outletId, itemId);

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/active');
      expect(res.body.data.activeOrder).toBeNull();

      activeUser = otherAdvisorUser;
      const otherRes = await request(app).get('/api/food-orders/active');
      expect(String(otherRes.body.data.activeOrder._id)).toBe(String(otherOrder._id));
    });

    test('a CANCELLED order never appears in /active', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: order._id }, { status: 'CANCELLED' });

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/active');
      expect(res.body.data.activeOrder).toBeNull();
    });

    test('a COMPLETED order never appears in /active', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: order._id }, { status: 'COMPLETED' });

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/active');
      expect(res.body.data.activeOrder).toBeNull();
    });

    test('a CHEF cannot call /active (403)', async () => {
      activeUser = chefUser;
      const res = await request(app).get('/api/food-orders/active');
      expect(res.status).toBe(403);
    });

    test('returns 401 when there is no authenticated user', async () => {
      activeUser = null;
      const res = await request(app).get('/api/food-orders/active');
      expect(res.status).toBe(401);
    });
  });

  // =======================================================================
  // F-8: Past order history
  // =======================================================================
  describe('F-8: Past order history', () => {
    test('returns an empty list when the advisor has no past orders', async () => {
      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/history');
      expect(res.status).toBe(200);
      expect(res.body.data.items).toEqual([]);
      expect(res.body.data.total).toBe(0);
    });

    test('returns only COMPLETED and CANCELLED orders, newest first', async () => {
      const { outletId, itemId } = await createOutletAndItem();

      const a = await placeCashOrder(advisorUser, outletId, itemId);
      const b = await placeCashOrder(advisorUser, outletId, itemId);
      const c = await placeCashOrder(advisorUser, outletId, itemId);

      await FoodOrder.updateOne({ _id: c._id }, { status: 'PLACED' });
      await FoodOrder.updateOne(
        { _id: b._id },
        { status: 'COMPLETED', createdAt: new Date(Date.now() - 60 * 1000) }
      );
      await FoodOrder.updateOne(
        { _id: a._id },
        { status: 'CANCELLED', cancellationReason: 'test', createdAt: new Date(Date.now() - 120 * 1000) }
      );

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/history');

      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(2);
      expect(res.body.data.items.map((i) => i._id)).toEqual([String(b._id), String(a._id)]);
    });

    test('cancelled orders carry cancellationReason and paymentStatus', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const order = await placeCashOrder(advisorUser, outletId, itemId);

      activeUser = advisorUser;
      await request(app).post(`/api/food-orders/${order._id}/cancel`).send({ reason: 'Test reason' });

      const res = await request(app).get('/api/food-orders/history');
      const cancelled = res.body.data.items.find((i) => String(i._id) === String(order._id));
      expect(cancelled).toBeTruthy();
      expect(cancelled.status).toBe('CANCELLED');
      expect(cancelled.cancellationReason).toBe('Test reason');
    });

    test('PLACED / RECEIVED / PREPARING orders are not in history', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      await placeCashOrder(advisorUser, outletId, itemId);
      const received = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: received._id }, { status: 'RECEIVED' });

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/history');
      expect(res.body.data.items).toHaveLength(0);
    });

    test('paginates with page and limit and reports total / totalPages', async () => {
      const { outletId, itemId } = await createOutletAndItem();
      const ids = [];
      for (let i = 0; i < 5; i++) {
        const o = await placeCashOrder(advisorUser, outletId, itemId);
        ids.push(o._id);
      }
      await FoodOrder.updateMany({ _id: { $in: ids } }, { status: 'COMPLETED' });

      activeUser = advisorUser;

      const page1 = await request(app).get('/api/food-orders/history?page=1&limit=2');
      expect(page1.status).toBe(200);
      expect(page1.body.data.items).toHaveLength(2);
      expect(page1.body.data.total).toBe(5);
      expect(page1.body.data.page).toBe(1);
      expect(page1.body.data.pageSize).toBe(2);
      expect(page1.body.data.totalPages).toBe(3);

      const page3 = await request(app).get('/api/food-orders/history?page=3&limit=2');
      expect(page3.body.data.items).toHaveLength(1);
    });

    test('clamps a limit above 100 to 100', async () => {
      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/history?limit=999');
      expect(res.status).toBe(200);
      expect(res.body.data.pageSize).toBe(100);
    });

    test("never returns another advisor's history", async () => {
      const { outletId, itemId } = await createOutletAndItem();

      const mine = await placeCashOrder(advisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: mine._id }, { status: 'COMPLETED' });

      const theirs = await placeCashOrder(otherAdvisorUser, outletId, itemId);
      await FoodOrder.updateOne({ _id: theirs._id }, { status: 'COMPLETED' });

      activeUser = advisorUser;
      const res = await request(app).get('/api/food-orders/history');
      expect(res.body.data.total).toBe(1);
      expect(String(res.body.data.items[0]._id)).toBe(String(mine._id));
    });

    test('a CHEF cannot call /history (403)', async () => {
      activeUser = chefUser;
      const res = await request(app).get('/api/food-orders/history');
      expect(res.status).toBe(403);
    });

    test('returns 401 when there is no authenticated user', async () => {
      activeUser = null;
      const res = await request(app).get('/api/food-orders/history');
      expect(res.status).toBe(401);
    });
  });

  // =======================================================================
  // F-6 (chef): Incoming orders, status transitions, reject + refund
  // =======================================================================
  describe('F-6 (chef): Incoming orders, status transitions, reject + refund', () => {
    // Chef's outlet/item — different name prefix so it never collides with
    // the advisor-side "Test Cancel Cafe" outlets.
    async function createChefOutletAndItem(chef = chefUser) {
      activeUser = adminUser;
      const outletRes = await request(app).post('/api/food-orders/outlets').send({
        name: `Test Chef Orders Cafe ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        location: 'Building T - Test',
        isOpen: true,
        supportsDelivery: true,
        chefUserId: chef._id,
      });
      if (outletRes.status !== 201) {
        throw new Error(`createChefOutlet failed (${outletRes.status}): ${JSON.stringify(outletRes.body)}`);
      }
      const outletId = outletRes.body.data._id;
      createdOutletIds.push(outletId);

      activeUser = chef;
      const itemRes = await request(app).post('/api/food-orders/chef/menu').send({
        name: 'Chef Test Sandwich',
        category: 'SANDWICHES',
        price: 100,
        isAvailable: true,
      });
      if (itemRes.status !== 201) {
        throw new Error(`addChefMenuItem failed (${itemRes.status}): ${JSON.stringify(itemRes.body)}`);
      }
      const itemId = itemRes.body.data[0]._id;

      return { outletId, itemId };
    }

    async function placeOrderForOutlet(outletId, itemId, { paymentMethod = 'CASH', fulfillmentType = 'PICKUP' } = {}) {
      activeUser = advisorUser;
      const body = {
        outletId,
        items: [{ menuItemId: itemId, quantity: 1 }],
        fulfillmentType,
        paymentMethod,
      };
      if (fulfillmentType === 'DELIVERY') body.deliveryLocation = 'C7.302';
      if (paymentMethod === 'GATEWAY') {
        body.testCardNumber = '4242424242424242';
        body.expiry = '12/29';
        body.cvv = '123';
      }
      const res = await request(app).post('/api/food-orders').send(body);
      if (res.status !== 201) {
        throw new Error(`createOrder failed (${res.status}): ${JSON.stringify(res.body)}`);
      }
      createdOrderIds.push(res.body.data.order._id);
      return res.body.data.order;
    }

    // ─── View ───────────────────────────────────────────────────────────
    describe('GET /chef/orders', () => {
      test("returns only orders for the chef's own outlet", async () => {
        const mine = await createChefOutletAndItem(chefUser);
        const theirs = await createChefOutletAndItem(otherChefUser);

        await placeOrderForOutlet(mine.outletId, mine.itemId);
        await placeOrderForOutlet(theirs.outletId, theirs.itemId);

        activeUser = chefUser;
        const res = await request(app).get('/api/food-orders/chef/orders');
        expect(res.status).toBe(200);
        expect(res.body.data.total).toBe(1);
        expect(res.body.data.items.every((i) => String(i.outlet) !== String(theirs.outletId))).toBe(true);
      });

      test('excludes terminal statuses by default', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const o = await placeOrderForOutlet(outletId, itemId);
        await FoodOrder.updateOne({ _id: o._id }, { status: 'COMPLETED' });

        activeUser = chefUser;
        const res = await request(app).get('/api/food-orders/chef/orders');
        expect(res.status).toBe(200);
        expect(res.body.data.total).toBe(0);
      });

      test('filters by ?status=PLACED', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const o1 = await placeOrderForOutlet(outletId, itemId);
        const o2 = await placeOrderForOutlet(outletId, itemId);
        await FoodOrder.updateOne({ _id: o2._id }, { status: 'RECEIVED' });

        activeUser = chefUser;
        const res = await request(app).get('/api/food-orders/chef/orders?status=PLACED');
        expect(res.status).toBe(200);
        expect(res.body.data.items).toHaveLength(1);
        expect(String(res.body.data.items[0]._id)).toBe(String(o1._id));
      });

      test('a CHEF with no assigned outlet → 404', async () => {
        const orphanChef = await User.create({
          fullName: 'Orphan Chef',
          email: `test.chef.orphan.${Date.now()}@guc.edu.eg`,
          password: await hashPassword('Password123!'),
          role: 'CHEF',
          status: 'ACTIVE',
        });

        activeUser = orphanChef;
        const res = await request(app).get('/api/food-orders/chef/orders');
        expect(res.status).toBe(404);

        await User.deleteOne({ _id: orphanChef._id });
      });

      test('an ADVISOR calling the chef route → 403', async () => {
        activeUser = advisorUser;
        const res = await request(app).get('/api/food-orders/chef/orders');
        expect(res.status).toBe(403);
      });
    });

    // ─── Transitions ────────────────────────────────────────────────────
    describe('PATCH /chef/orders/:id/status', () => {
      test('PLACED → RECEIVED works and does NOT require an estimate', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'RECEIVED' });

        expect(res.status).toBe(200);
        expect(res.body.data.order.status).toBe('RECEIVED');
        expect(res.body.data.order.estimatedMinutes).toBeNull();
        expect(res.body.data.order.estimatedReadyAt).toBeNull();
      });

      test('RECEIVED → PREPARING requires estimatedMinutes', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);
        await FoodOrder.updateOne({ _id: order._id }, { status: 'RECEIVED' });

        activeUser = chefUser;
        const missing = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'PREPARING' });
        expect(missing.status).toBe(400);
        expect(missing.body.message).toMatch(/estimated completion time/i);

        const zero = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'PREPARING', estimatedMinutes: 0 });
        expect(zero.status).toBe(400);

        const ok = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'PREPARING', estimatedMinutes: 15 });
        expect(ok.status).toBe(200);
        expect(ok.body.data.order.status).toBe('PREPARING');
        expect(ok.body.data.order.estimatedMinutes).toBe(15);
        const delta = new Date(ok.body.data.order.estimatedReadyAt).getTime() - Date.now();
        expect(delta).toBeGreaterThan(14 * 60 * 1000);
        expect(delta).toBeLessThan(16 * 60 * 1000);
      });

      test('PLACED → PREPARING is 409 (skips RECEIVED)', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'PREPARING', estimatedMinutes: 10 });
        expect(res.status).toBe(409);
      });

      test('PICKUP happy path: PLACED → RECEIVED → PREPARING → READY_FOR_PICKUP → COMPLETED', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);

        activeUser = chefUser;
        for (const body of [
          { status: 'RECEIVED' },
          { status: 'PREPARING', estimatedMinutes: 10 },
          { status: 'READY_FOR_PICKUP' },
          { status: 'COMPLETED' },
        ]) {
          const res = await request(app)
            .patch(`/api/food-orders/chef/orders/${order._id}/status`)
            .send(body);
          expect(res.status).toBe(200);
        }

        const final = await FoodOrder.findById(order._id).lean();
        expect(final.status).toBe('COMPLETED');
        expect(final.statusHistory.map((h) => h.status)).toEqual([
          'PLACED', 'RECEIVED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED',
        ]);
      });

      test('DELIVERY happy path: PREPARING → OUT_FOR_DELIVERY → COMPLETED', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId, { fulfillmentType: 'DELIVERY' });
        await FoodOrder.updateOne(
          { _id: order._id },
          { status: 'PREPARING', estimatedMinutes: 10, estimatedReadyAt: new Date(Date.now() + 10 * 60 * 1000) }
        );

        activeUser = chefUser;
        const out = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'OUT_FOR_DELIVERY' });
        expect(out.status).toBe(200);

        const done = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'COMPLETED' });
        expect(done.status).toBe(200);
      });

      test('PICKUP order cannot go OUT_FOR_DELIVERY', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);
        await FoodOrder.updateOne(
          { _id: order._id },
          { status: 'PREPARING', estimatedMinutes: 10, estimatedReadyAt: new Date(Date.now() + 10 * 60 * 1000) }
        );

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'OUT_FOR_DELIVERY' });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/OUT_FOR_DELIVERY is only valid for DELIVERY/);
      });

      test('DELIVERY order cannot go READY_FOR_PICKUP', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId, { fulfillmentType: 'DELIVERY' });
        await FoodOrder.updateOne(
          { _id: order._id },
          { status: 'PREPARING', estimatedMinutes: 10, estimatedReadyAt: new Date(Date.now() + 10 * 60 * 1000) }
        );

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'READY_FOR_PICKUP' });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/READY_FOR_PICKUP is only valid for PICKUP/);
      });

            test('a chef with no assigned outlet gets 404 before any order lookup', async () => {
        const { outletId, itemId } = await createChefOutletAndItem(chefUser);
        const order = await placeOrderForOutlet(outletId, itemId);

        // otherChefUser has no outlet in this test — getChefOutlet throws first.
        activeUser = otherChefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'RECEIVED' });
        expect(res.status).toBe(404);
        expect(res.body.message).toMatch(/No food outlet is assigned/);
      });

      test("another chef's order is not found (404)", async () => {
        // Give chefUser an outlet+item and place an order against it.
        const mine = await createChefOutletAndItem(chefUser);
        const order = await placeOrderForOutlet(mine.outletId, mine.itemId);

        // Give otherChefUser their OWN outlet so getChefOutlet succeeds,
        // and the request reaches the order-ownership check.
        await createChefOutletAndItem(otherChefUser);

        activeUser = otherChefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'RECEIVED' });
        expect(res.status).toBe(404);
        expect(res.body.message).toMatch(/not found/i);
      });

      test('an ADVISOR cannot transition status (403)', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);

        activeUser = advisorUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'RECEIVED' });
        expect(res.status).toBe(403);
      });

      test('bad order id → 400', async () => {
        activeUser = chefUser;
        const res = await request(app)
          .patch('/api/food-orders/chef/orders/not-an-id/status')
          .send({ status: 'RECEIVED' });
        expect(res.status).toBe(400);
      });

      test('missing next status → 400', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({});
        expect(res.status).toBe(400);
      });
    });

    // ─── Reject + refund ────────────────────────────────────────────────
    describe('REJECT: refund (Stripe / GATEWAY / CASH) + audit', () => {
      test('PLACED → REJECTED on a GATEWAY order → paymentStatus REFUNDED, no Stripe call', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId, { paymentMethod: 'GATEWAY' });

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED', reason: 'Out of ingredients' });

        expect(res.status).toBe(200);
        expect(res.body.data.order.status).toBe('REJECTED');
        expect(res.body.data.order.paymentStatus).toBe('REFUNDED');
        expect(res.body.data.order.cancellationReason).toBe('Out of ingredients');
        expect(mockRefundCreate).not.toHaveBeenCalled();
      });

      test('PLACED → REJECTED on a STRIPE order → Stripe refund called with the payment intent', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placePaidStripeOrder(advisorUser, outletId, itemId, {
          paymentIntentId: 'pi_test_chef_reject',
        });

        process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_tests';
        mockRefundCreate.mockResolvedValue({ id: 're_test_chef', status: 'succeeded' });

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED', reason: 'Kitchen closed' });

        expect(res.status).toBe(200);
        expect(res.body.data.order.status).toBe('REJECTED');
        expect(res.body.data.order.paymentStatus).toBe('REFUNDED');
        expect(mockRefundCreate).toHaveBeenCalledTimes(1);
        expect(mockRefundCreate).toHaveBeenCalledWith({ payment_intent: 'pi_test_chef_reject' });
      });

      test('STRIPE reject still rejects and records the failure when Stripe rejects', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placePaidStripeOrder(advisorUser, outletId, itemId, {
          paymentIntentId: 'pi_test_chef_fail',
        });

        process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key_for_tests';
        mockRefundCreate.mockRejectedValue(new Error('No such payment_intent'));

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED' });

        expect(res.status).toBe(200);
        expect(res.body.data.order.status).toBe('REJECTED');
        expect(res.body.data.order.paymentStatus).toBe('PAID');
        expect(res.body.data.order.statusHistory.some((h) => /Stripe refund failed/i.test(h.note))).toBe(true);
      });

      test('STRIPE reject with no key still rejects (refund pending)', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placePaidStripeOrder(advisorUser, outletId, itemId, {
          paymentIntentId: 'pi_test_no_key',
        });

        // No STRIPE_SECRET_KEY in env
        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED' });

        expect(res.status).toBe(200);
        expect(res.body.data.order.status).toBe('REJECTED');
        expect(res.body.data.order.paymentStatus).toBe('PAID');
        expect(mockRefundCreate).not.toHaveBeenCalled();
      });

      test('CASH reject moves to REJECTED with no refund', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId, { paymentMethod: 'CASH' });

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED' });

        expect(res.status).toBe(200);
        expect(res.body.data.order.status).toBe('REJECTED');
        expect(res.body.data.order.paymentStatus).toBe('PENDING');
      });

      test('READY_FOR_PICKUP → REJECTED is blocked (409)', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId);
        await FoodOrder.updateOne({ _id: order._id }, { status: 'READY_FOR_PICKUP' });

        activeUser = chefUser;
        const res = await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED' });
        expect(res.status).toBe(409);
      });

      test('rejected order appears in advisor history with cancellationReason', async () => {
        const { outletId, itemId } = await createChefOutletAndItem();
        const order = await placeOrderForOutlet(outletId, itemId, { paymentMethod: 'CASH' });

        activeUser = chefUser;
        await request(app)
          .patch(`/api/food-orders/chef/orders/${order._id}/status`)
          .send({ status: 'REJECTED', reason: 'Kitchen equipment failure' });

        activeUser = advisorUser;
        const res = await request(app).get('/api/food-orders/history');
        const rejected = res.body.data.items.find((i) => String(i._id) === String(order._id));
        expect(rejected).toBeTruthy();
        expect(rejected.status).toBe('REJECTED');
        expect(rejected.cancellationReason).toBe('Kitchen equipment failure');
      });
    });
  });
});