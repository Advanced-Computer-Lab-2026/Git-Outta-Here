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
const chefsData = require('../seed/data/chefs.json');

jest.mock('../socket', () => ({
  emitToUser: jest.fn(() => true),
}));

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

  app.post('/api/food-orders/outlets', protect, authorize('ADMINISTRATOR'), foodOrderController.createOutlet);
  app.get('/api/food-orders/outlets/all', protect, authorize('ADMINISTRATOR'), foodOrderController.getAllOutletsAdmin);
  app.patch('/api/food-orders/outlets/:id', protect, authorize('ADMINISTRATOR'), foodOrderController.updateOutlet);

  app.get('/api/food-orders/chef/outlet', protect, authorize('CHEF'), foodOrderController.getMyChefOutlet);
  app.post('/api/food-orders/chef/menu', protect, authorize('CHEF'), foodOrderController.addMenuItem);
  app.patch('/api/food-orders/chef/menu/:itemId', protect, authorize('CHEF'), foodOrderController.updateMenuItem);

  app.get('/api/food-orders/outlets', protect, authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'), foodOrderController.getActiveOutletsAndMenus);
  app.post('/api/food-orders', protect, authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'), foodOrderController.createOrder);
  app.post('/api/food-orders/:id/checkout', protect, authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'), foodOrderController.createOrderCheckoutSession);
  app.get('/api/food-orders/checkout/:sessionId/confirm', protect, authorize('ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'), foodOrderController.confirmOrderCheckoutSession);

  app.use(errorHandler);
  return app;
}

describe('Mini Talabat — Requirements F-1 to F-5 (Existing Database Users)', () => {
  let app;
  let activeUser;

  let adminUser;
  let advisorUser;
  let chef1User;
  let chef2User;

  const createdOutletIds = [];
  const createdOrderIds = [];

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI, {
        family: 4,
        serverSelectionTimeoutMS: 20000,
      });
    }

    // 1. Load existing Administrator and Advisor users from the database
    adminUser = await User.findOne({ role: 'ADMINISTRATOR', status: 'ACTIVE' });
    advisorUser = await User.findOne({ role: 'ADVISOR', status: 'ACTIVE' });

    if (!adminUser) {
      throw new Error('No existing ADMINISTRATOR user found in the database. Run `node seed/seed.js` first.');
    }
    if (!advisorUser) {
      throw new Error('No existing ADVISOR user found in the database. Run `node seed/seed.js` first.');
    }

    // 2. Load Chef users from chefs.json in DB, or create them if not yet seeded
    const ensureChef = async (chefCfg) => {
      const email = chefCfg.email.toLowerCase();
      let user = await User.findOne({ email });
      if (!user) {
        user = await User.create({
          fullName: chefCfg.fullName,
          email,
          password: await hashPassword(chefCfg.password || 'Password123!'),
          role: 'CHEF',
          status: 'ACTIVE',
        });
      }
      return user;
    };

    // Use two dedicated test-scoped chef accounts so existing seeded outlets are never disturbed
    chef1User = await ensureChef({
      fullName: 'Test Chef One',
      email: 'test.chef1@guc.edu.eg',
      password: 'Password123!',
    });
    chef2User = await ensureChef({
      fullName: 'Test Chef Two',
      email: 'test.chef2@guc.edu.eg',
      password: 'Password123!',
    });

    // Also verify chefs.json accounts exist in DB (creates if seed.js hasn't been run yet)
    for (const c of chefsData) {
      await ensureChef(c);
    }

    app = createTestApp(() => activeUser);
  }, 30000);

  afterEach(async () => {
    // Clean up only the test orders and outlets created during each test
    if (createdOrderIds.length > 0) {
      await FoodOrder.deleteMany({ _id: { $in: createdOrderIds } });
      createdOrderIds.length = 0;
    }
    if (createdOutletIds.length > 0) {
      await FoodOutlet.deleteMany({ _id: { $in: createdOutletIds } });
      createdOutletIds.length = 0;
    }
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $in: ['test.chef1@guc.edu.eg', 'test.chef2@guc.edu.eg'] } });
    await mongoose.disconnect();
  }, 30000);

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.STRIPE_SECRET_KEY;
    activeUser = adminUser;
  });

  // =========================================================================
  // F-1: Administrator creates & manages outlets and assigns CHEF users
  // =========================================================================
  describe('F-1: Outlet Creation & Chef Assignment', () => {
    test('creates a campus food outlet assigned to an existing CHEF user', async () => {
      activeUser = adminUser;
      const res = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Test Pronto ${Date.now()}`,
          location: 'Building C - Ground Floor',
          operatingHours: '08:00 AM - 05:00 PM',
          supportsDelivery: true,
          chefUserId: chef1User._id,
        });

      expect(res.status).toBe(201);
      createdOutletIds.push(res.body.data._id);
      expect(String(res.body.data.chefUser)).toBe(String(chef1User._id));
    });

    test('blocks assigning an existing ADVISOR user to an outlet', async () => {
      activeUser = adminUser;
      const res = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Invalid Outlet ${Date.now()}`,
          location: 'Building A',
          chefUserId: advisorUser._id,
        });

      expect(res.status).toBe(400);
    });

    test('blocks assigning the same CHEF user to two outlets', async () => {
      activeUser = adminUser;
      const first = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Test Outlet A ${Date.now()}`,
          location: 'Building A',
          chefUserId: chef1User._id,
        });
      createdOutletIds.push(first.body.data._id);

      const dup = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Test Outlet B ${Date.now()}`,
          location: 'Building B',
          chefUserId: chef1User._id,
        });

      expect(dup.status).toBe(400);
    });

    test('blocks existing ADVISOR user from creating an outlet', async () => {
      activeUser = advisorUser;
      const res = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Unauthorized Outlet ${Date.now()}`,
          location: 'Building C',
          chefUserId: chef1User._id,
        });

      expect(res.status).toBe(403);
    });
  });

  // =========================================================================
  // F-2: Chef authentication & role isolation on Chef routes
  // =========================================================================
  describe('F-2: Chef Portal Access & Role Scoping', () => {
    test('allows assigned CHEF to fetch their outlet and blocks existing ADVISOR with 403', async () => {
      activeUser = adminUser;
      const created = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Test Cafe ${Date.now()}`,
          location: 'Building C',
          chefUserId: chef1User._id,
        });
      createdOutletIds.push(created.body.data._id);

      activeUser = chef1User;
      const chefRes = await request(app).get('/api/food-orders/chef/outlet');
      expect(chefRes.status).toBe(200);
      expect(String(chefRes.body.data._id)).toBe(created.body.data._id);

      activeUser = advisorUser;
      const advisorRes = await request(app).get('/api/food-orders/chef/outlet');
      expect(advisorRes.status).toBe(403);
    });

    test('returns 404 when a CHEF has no assigned outlet', async () => {
      activeUser = chef2User;
      const res = await request(app).get('/api/food-orders/chef/outlet');
      expect(res.status).toBe(404);
    });
  });

  // =========================================================================
  // F-3: Chef creates, updates, and toggles menu item availability + outletId
  // =========================================================================
  describe('F-3: Menu Management & Outlet Reference', () => {
    let outletId;

    beforeEach(async () => {
      activeUser = adminUser;
      const created = await request(app)
        .post('/api/food-orders/outlets')
        .send({
          name: `Test Menu Cafe ${Date.now()}`,
          location: 'Building C',
          chefUserId: chef1User._id,
        });
      outletId = created.body.data._id;
      createdOutletIds.push(outletId);
    });

    test('adds a menu item with outletId stamped and updates availability/price', async () => {
      activeUser = chef1User;
      const addRes = await request(app)
        .post('/api/food-orders/chef/menu')
        .send({
          name: 'Chicken Panini',
          description: 'Grilled panini with pesto',
          category: 'SANDWICHES',
          price: 95,
          prepTimeMinutes: 12,
          isAvailable: true,
        });

      expect(addRes.status).toBe(201);
      const addedItem = addRes.body.data[0];
      expect(String(addedItem.outletId)).toBe(String(outletId));

      const patchRes = await request(app)
        .patch(`/api/food-orders/chef/menu/${addedItem._id}`)
        .send({ price: 110, isAvailable: false });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data[0].price).toBe(110);
      expect(patchRes.body.data[0].isAvailable).toBe(false);
    });
  });

  // =========================================================================
  // F-4 & F-5: Existing Advisor browses menus and places orders
  // =========================================================================
  describe('F-4 & F-5: Advisor Menu Browsing & Order Placement', () => {
    let outletId;
    let availableItemId;
    let unavailableItemId;
    let secondOutletItemId;

    beforeEach(async () => {
      activeUser = adminUser;
      const o1 = await request(app).post('/api/food-orders/outlets').send({
        name: `Test Open Cafe ${Date.now()}`,
        location: 'Building C',
        isOpen: true,
        supportsDelivery: true,
        chefUserId: chef1User._id,
      });
      outletId = o1.body.data._id;
      createdOutletIds.push(outletId);

      const o2 = await request(app).post('/api/food-orders/outlets').send({
        name: `Test Pickup Cafe ${Date.now()}`,
        location: 'Building B',
        isOpen: true,
        supportsDelivery: false,
        chefUserId: chef2User._id,
      });
      createdOutletIds.push(o2.body.data._id);

      activeUser = chef1User;
      const m1 = await request(app).post('/api/food-orders/chef/menu').send({
        name: 'Club Sandwich',
        category: 'SANDWICHES',
        price: 120,
        isAvailable: true,
      });
      availableItemId = m1.body.data[0]._id;

      const m2 = await request(app).post('/api/food-orders/chef/menu').send({
        name: 'Sold Out Brownie',
        category: 'DESSERTS',
        price: 55,
        isAvailable: false,
      });
      unavailableItemId = m2.body.data[1]._id;

      activeUser = chef2User;
      const m3 = await request(app).post('/api/food-orders/chef/menu').send({
        name: 'Turkish Coffee',
        category: 'DRINKS',
        price: 40,
        isAvailable: true,
      });
      secondOutletItemId = m3.body.data[0]._id;
    }, 10000);

    test('F-4: existing Advisor sees only available items for open outlets', async () => {
      activeUser = advisorUser;
      const res = await request(app).get(`/api/food-orders/outlets?outletId=${outletId}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].menuItems).toHaveLength(1);
      expect(res.body.data[0].menuItems[0].name).toBe('Club Sandwich');
    });

    test('F-5: existing Advisor places PICKUP CASH order', async () => {
      activeUser = advisorUser;
      const res = await request(app)
        .post('/api/food-orders')
        .send({
          outletId,
          items: [{ menuItemId: availableItemId, quantity: 2 }],
          fulfillmentType: 'PICKUP',
          paymentMethod: 'CASH',
        });

      expect(res.status).toBe(201);
      createdOrderIds.push(res.body.data.order._id);
      expect(res.body.data.order.totalAmount).toBe(240);
      expect(res.body.data.order.status).toBe('PLACED');
    });

    test('F-5: existing Advisor places DELIVERY GATEWAY order with test card', async () => {
      activeUser = advisorUser;
      const res = await request(app)
        .post('/api/food-orders')
        .send({
          outletId,
          items: [{ menuItemId: availableItemId, quantity: 1 }],
          fulfillmentType: 'DELIVERY',
          deliveryLocation: 'C7.302',
          paymentMethod: 'GATEWAY',
          testCardNumber: '4242424242424242',
          expiry: '12/29',
          cvv: '123',
        });

      expect(res.status).toBe(201);
      createdOrderIds.push(res.body.data.order._id);
      expect(res.body.data.order.paymentStatus).toBe('PAID');
      expect(res.body.data.order.cardLast4).toBe('4242');
    });

    test('F-5: rejects unavailable item, cross-outlet item, and declined card', async () => {
      activeUser = advisorUser;

      const unavailRes = await request(app).post('/api/food-orders').send({
        outletId,
        items: [{ menuItemId: unavailableItemId, quantity: 1 }],
        fulfillmentType: 'PICKUP',
        paymentMethod: 'CASH',
      });
      expect(unavailRes.status).toBe(400);

      const crossRes = await request(app).post('/api/food-orders').send({
        outletId,
        items: [{ menuItemId: secondOutletItemId, quantity: 1 }],
        fulfillmentType: 'PICKUP',
        paymentMethod: 'CASH',
      });
      expect(crossRes.status).toBe(400);

      const declineRes = await request(app).post('/api/food-orders').send({
        outletId,
        items: [{ menuItemId: availableItemId, quantity: 1 }],
        fulfillmentType: 'PICKUP',
        paymentMethod: 'GATEWAY',
        testCardNumber: '4000000000000002',
        expiry: '12/29',
        cvv: '123',
      });
      expect(declineRes.status).toBe(402);
    });
  });
});