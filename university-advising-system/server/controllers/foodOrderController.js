const FoodOutlet = require('../models/FoodOutlet');
const FoodOrder = require('../models/FoodOrder');
const User = require('../models/User');
const FoodOrderService = require('../services/foodOrderService');
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');
const { successResponse, errorResponse } = require('../utils/response');
const { emitToUser } = require('../socket');

const VALID_CATEGORIES = ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'];

// Matches extraHoursController.js getStripe()
const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY || process.env.PAYMENT_SECRET_KEY;
  if (!key) return null;
  // eslint-disable-next-line global-require
  return require('stripe')(key);
};

// Matches extraHoursController.js validateCardDetails() — never stores expiry or CVV
const validateCardDetails = (expiry, cvv) => {
  const match = /^(\d{2})\/(\d{2})$/.exec(String(expiry || '').trim());
  if (!match) return 'Enter the card expiry date as MM/YY.';
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return 'The card expiry month must be between 01 and 12.';
  const now = new Date();
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
    return 'Your card has expired.';
  }
  if (!/^\d{3}$/.test(String(cvv || '').trim())) return 'Enter the 3-digit CVV on the back of the card.';
  return null;
};

// ==========================================
// F-1: Administrator — Create & Manage Outlets
// ==========================================
exports.createOutlet = async (req, res, next) => {
  try {
    const { name, location, operatingHours, isOpen, supportsDelivery, chefUserId } = req.body;

    if (!name?.trim() || !location?.trim() || !chefUserId) {
      return errorResponse(res, 'Outlet name, campus location, and assigned Chef/Cafe user ID are required.', 400);
    }

    const chefUser = await User.findById(chefUserId);
    if (!chefUser) return errorResponse(res, 'Assigned Chef/Cafe user not found.', 404);
    if (chefUser.role !== 'CHEF') return errorResponse(res, 'Assigned user must have the CHEF role.', 400);

    const existingAssignment = await FoodOutlet.findOne({ chefUser: chefUserId });
    if (existingAssignment) {
      return errorResponse(res, 'This Chef/Cafe user is already assigned to another food outlet.', 400);
    }

    const outlet = await FoodOutlet.create({
      name: name.trim(),
      location: location.trim(),
      operatingHours: operatingHours?.trim() || '08:00 AM - 06:00 PM',
      isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
      supportsDelivery: supportsDelivery !== undefined ? Boolean(supportsDelivery) : true,
      chefUser: chefUser._id,
      menuItems: []
    });

    return successResponse(res, outlet, 'Campus food outlet created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.getAllOutletsAdmin = async (req, res, next) => {
  try {
    const outlets = await FoodOutlet.find()
      .populate('chefUser', 'fullName email role status')
      .sort({ createdAt: -1 });
    return successResponse(res, outlets, 'All campus food outlets fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.updateOutlet = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, location, operatingHours, isOpen, supportsDelivery, chefUserId } = req.body;

    const outlet = await FoodOutlet.findById(id);
    if (!outlet) return errorResponse(res, 'Campus food outlet not found.', 404);

    if (chefUserId && String(chefUserId) !== String(outlet.chefUser)) {
      const chefUser = await User.findById(chefUserId);
      if (!chefUser) return errorResponse(res, 'Assigned Chef/Cafe user not found.', 404);
      if (chefUser.role !== 'CHEF') return errorResponse(res, 'Assigned user must have the CHEF role.', 400);

      const conflict = await FoodOutlet.findOne({ chefUser: chefUserId, _id: { $ne: outlet._id } });
      if (conflict) return errorResponse(res, 'This Chef/Cafe user is already assigned to another outlet.', 400);
      outlet.chefUser = chefUser._id;
    }

    if (name !== undefined) outlet.name = name.trim();
    if (location !== undefined) outlet.location = location.trim();
    if (operatingHours !== undefined) outlet.operatingHours = operatingHours.trim();
    if (isOpen !== undefined) outlet.isOpen = Boolean(isOpen);
    if (supportsDelivery !== undefined) outlet.supportsDelivery = Boolean(supportsDelivery);

    await outlet.save();
    return successResponse(res, outlet, 'Campus food outlet updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.deleteOutlet = async (req, res, next) => {
  try {
    const outlet = await FoodOutlet.findById(req.params.id);
    if (!outlet) return errorResponse(res, 'Campus food outlet not found.', 404);

    const activeOrders = await FoodOrder.countDocuments({
      outlet: outlet._id,
      status: { $nin: ['DELIVERED', 'COMPLETED', 'CANCELLED'] },
    });
    if (activeOrders > 0) {
      return errorResponse(
        res,
        `Cannot delete ${outlet.name} while ${activeOrders} active order(s) are still in progress.`,
        400
      );
    }

    await outlet.deleteOne();
    return successResponse(res, { id: req.params.id }, 'Campus food outlet deleted successfully');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// F-2 & F-3: Chef / Cafe — Portal Session & Menu Management
// ==========================================
exports.getMyChefOutlet = async (req, res, next) => {
  try {
    const outlet = await FoodOutlet.findOne({ chefUser: req.user.id }).populate('chefUser', 'fullName email role');
    if (!outlet) return errorResponse(res, 'No food outlet is assigned to this Chef/Cafe account.', 404);
    return successResponse(res, outlet, 'Assigned Chef/Cafe outlet fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.addMenuItem = async (req, res, next) => {
  try {
    const outlet = await FoodOutlet.findOne({ chefUser: req.user.id });
    if (!outlet) return errorResponse(res, 'Assigned food outlet not found.', 404);

    const { name, description, category, price, prepTimeMinutes, isAvailable } = req.body;
    if (!name?.trim() || price === undefined || Number(price) < 0) {
      return errorResponse(res, 'Valid item name and non-negative price (EGP) are required.', 400);
    }

    const normalizedCategory = String(category || 'MEALS').toUpperCase();
    if (!VALID_CATEGORIES.includes(normalizedCategory)) {
      return errorResponse(res, `Invalid category. Allowed: ${VALID_CATEGORIES.join(', ')}`, 400);
    }

    outlet.menuItems.push({
      outletId: outlet._id,
      name: name.trim(),
      description: String(description || '').trim(),
      category: normalizedCategory,
      price: Number(price),
      prepTimeMinutes: Math.max(1, Number(prepTimeMinutes) || 10),
      isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : true
    });

    await outlet.save();
    return successResponse(res, outlet.menuItems, 'Menu item added successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.updateMenuItem = async (req, res, next) => {
  try {
    const outlet = await FoodOutlet.findOne({ chefUser: req.user.id });
    if (!outlet) return errorResponse(res, 'Assigned food outlet not found.', 404);

    const item = outlet.menuItems.id(req.params.itemId);
    if (!item) return errorResponse(res, 'Menu item not found in your assigned outlet.', 404);
    if (String(item.outletId) !== String(outlet._id)) {
      return errorResponse(res, 'Menu item does not belong to your assigned outlet.', 403);
    }

    const { name, description, category, price, prepTimeMinutes, isAvailable } = req.body;
    if (name !== undefined) item.name = name.trim();
    if (description !== undefined) item.description = description.trim();
    if (category !== undefined) {
      const normalizedCategory = String(category).toUpperCase();
      if (!VALID_CATEGORIES.includes(normalizedCategory)) {
        return errorResponse(res, `Invalid category. Allowed: ${VALID_CATEGORIES.join(', ')}`, 400);
      }
      item.category = normalizedCategory;
    }
    if (price !== undefined) {
      if (Number(price) < 0) return errorResponse(res, 'Price cannot be negative.', 400);
      item.price = Number(price);
    }
    if (prepTimeMinutes !== undefined) item.prepTimeMinutes = Math.max(1, Number(prepTimeMinutes));
    if (isAvailable !== undefined) item.isAvailable = Boolean(isAvailable);

    await outlet.save();
    return successResponse(res, outlet.menuItems, 'Menu item updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.deleteMenuItem = async (req, res, next) => {
  try {
    const outlet = await FoodOutlet.findOne({ chefUser: req.user.id });
    if (!outlet) return errorResponse(res, 'Assigned food outlet not found.', 404);

    const item = outlet.menuItems.id(req.params.itemId);
    if (!item) return errorResponse(res, 'Menu item not found in your assigned outlet.', 404);
    if (String(item.outletId) !== String(outlet._id)) {
      return errorResponse(res, 'Menu item does not belong to your assigned outlet.', 403);
    }

    item.deleteOne();
    await outlet.save();
    return successResponse(res, outlet.menuItems, 'Menu item deleted successfully');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// F-4: Advisor / Staff — Browse Active Outlets & Available Menu Items
// ==========================================
exports.getActiveOutletsAndMenus = async (req, res, next) => {
  try {
    const { outletId, category } = req.query;
    const query = { isOpen: true };
    if (outletId) query._id = outletId;

    const outlets = await FoodOutlet.find(query)
      .select('name location operatingHours isOpen supportsDelivery menuItems')
      .lean();

    const normalizedCategory = category ? String(category).toUpperCase() : null;
    const formatted = outlets.map((outlet) => ({
      ...outlet,
      menuItems: (outlet.menuItems || []).filter((item) => {
        const matchesOutlet = String(item.outletId || outlet._id) === String(outlet._id);
        const matchesCategory = !normalizedCategory || item.category === normalizedCategory;
        return item.isAvailable && matchesOutlet && matchesCategory;
      })
    }));

    return successResponse(res, formatted, 'Active campus food outlets and menus fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Helper: Build Stripe Checkout Session for a FoodOrder (mirrors extraHoursController.createCheckoutSession)
async function buildStripeCheckoutForOrder(stripe, order, outletName, clientOrigin) {
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: order.items.map((snap) => ({
      quantity: snap.quantity,
      price_data: {
        currency: 'egp',
        unit_amount: Math.round(snap.price * 100),
        product_data: { name: `${outletName} — ${snap.name}` }
      }
    })),
    metadata: { foodOrderId: String(order._id), orderNumber: order.orderNumber },
    success_url: `${clientOrigin}/advisor/food-orders?food_stripe_session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientOrigin}/advisor/food-orders?food_order_id=${order._id}&food_stripe_cancelled=1`
  });

  order.stripeSessionId = session.id;
  await order.save();
  return session;
}

// ==========================================
// F-5: Advisor / Staff — Place Food Order (CASH, STRIPE Hosted, or GATEWAY Sandbox)
// ==========================================
exports.createOrder = async (req, res, next) => {
  try {
    const {
      outletId,
      items, // [{ menuItemId, quantity }]
      fulfillmentType, // 'PICKUP' | 'DELIVERY'
      deliveryLocation,
      specialInstructions,
      paymentMethod // 'STRIPE' | 'GATEWAY' | 'CASH'
    } = req.body;

    if (!outletId || !Array.isArray(items) || items.length === 0) {
      return errorResponse(res, 'A single food outlet and at least one menu item are required.', 400);
    }

    const normalizedFulfillment = String(fulfillmentType || '').toUpperCase();
    if (!['PICKUP', 'DELIVERY'].includes(normalizedFulfillment)) {
      return errorResponse(res, 'Fulfillment type must be PICKUP or DELIVERY.', 400);
    }

    if (normalizedFulfillment === 'DELIVERY' && !String(deliveryLocation || '').trim()) {
      return errorResponse(res, 'Campus building/office location is required for DELIVERY orders.', 400);
    }

    const normalizedPayment = String(paymentMethod || '').toUpperCase();
    if (!['STRIPE', 'GATEWAY', 'CASH'].includes(normalizedPayment)) {
      return errorResponse(res, 'Payment method must be STRIPE, GATEWAY, or CASH.', 400);
    }

    const outlet = await FoodOutlet.findById(outletId);
    if (!outlet || !outlet.isOpen) {
      return errorResponse(res, 'Selected food outlet is currently closed or unavailable.', 400);
    }

    if (normalizedFulfillment === 'DELIVERY' && !outlet.supportsDelivery) {
      return errorResponse(res, `${outlet.name} only supports PICKUP orders.`, 400);
    }

    let totalAmount = 0;
    const itemSnapshots = [];

    for (const reqItem of items) {
      const menuDoc = outlet.menuItems.id(reqItem.menuItemId);
      if (!menuDoc) {
        return errorResponse(res, `Menu item ${reqItem.menuItemId} was not found in ${outlet.name}.`, 400);
      }
      if (menuDoc.outletId && String(menuDoc.outletId) !== String(outlet._id)) {
        return errorResponse(res, `Menu item ${menuDoc.name} does not belong to ${outlet.name}.`, 400);
      }
      if (!menuDoc.isAvailable) {
        return errorResponse(res, `Menu item "${menuDoc.name}" is currently unavailable.`, 400);
      }

      const qty = Math.max(1, Number(reqItem.quantity) || 1);
      const subtotal = menuDoc.price * qty;
      totalAmount += subtotal;

      itemSnapshots.push({
        menuItemId: menuDoc._id,
        name: menuDoc.name,
        price: menuDoc.price,
        quantity: qty,
        subtotal
      });
    }

    // 1. Hosted Stripe Checkout Mode (matches extraHoursController.createCheckoutSession)
    if (normalizedPayment === 'STRIPE') {
      const stripe = getStripe();
      if (!stripe) {
        return errorResponse(res, 'The payment gateway is not configured on the server.', 503);
      }

      const order = await FoodOrder.create({
        customer: req.user.id,
        outlet: outlet._id,
        items: itemSnapshots,
        fulfillmentType: normalizedFulfillment,
        deliveryLocation: normalizedFulfillment === 'DELIVERY' ? deliveryLocation.trim() : outlet.location,
        specialInstructions: String(specialInstructions || '').trim(),
        totalAmount,
        currency: 'EGP',
        paymentMethod: 'STRIPE',
        paymentStatus: 'PENDING',
        status: 'PLACED',
        statusHistory: [{ status: 'PLACED', updatedBy: req.user.id, note: 'Awaiting Stripe Checkout payment' }]
      });

      const clientOrigin = req.headers.origin || process.env.CLIENT_URL || 'http://localhost:5173';
      const session = await buildStripeCheckoutForOrder(stripe, order, outlet.name, clientOrigin);

      return successResponse(
        res,
        { order, url: session.url, checkoutUrl: session.url, sessionId: session.id },
        'Stripe checkout page created.',
        201
      );
    }

    // 2. In-App Sandbox Card Simulation Mode (mirrors extraHoursController.payRequest GATEWAY)
    if (normalizedPayment === 'GATEWAY') {
      if (req.body.cancelled === true || req.body.action === 'CANCEL') {
        return errorResponse(res, 'Payment session was cancelled. No charges were made.', 400);
      }

      const cardError = validateCardDetails(req.body.expiry, req.body.cvv);
      if (cardError) return errorResponse(res, cardError, 400);

      const rawCard = String(req.body.testCardNumber || req.body.cardNumber || '').replace(/\s+/g, '');
      const safeLast4 = req.body.cardLast4
        ? String(req.body.cardLast4).slice(-4)
        : (rawCard ? rawCard.slice(-4) : '4242');
      const safeBrand = req.body.cardBrand || (rawCard.startsWith('4') ? 'Visa (Stripe test)' : 'Mastercard (Stripe test)');

      const declineMessages = {
        '4000000000000002': 'Your card was declined. Nothing was charged.',
        '4000000000000115': 'Your card has insufficient funds.',
        '4000000000000069': "Your card's security code (CVC) is incorrect.",
        '4000000000000010': 'Your card has expired.'
      };
      const last4Declines = {
        '0002': declineMessages['4000000000000002'],
        '0115': declineMessages['4000000000000115'],
        '0069': declineMessages['4000000000000069'],
        '0010': declineMessages['4000000000000010']
      };
      const declineReason = declineMessages[rawCard] || last4Declines[safeLast4];
      if (declineReason) {
        return errorResponse(res, declineReason, 402);
      }

      const paidAt = new Date();
      const order = await FoodOrder.create({
        customer: req.user.id,
        outlet: outlet._id,
        items: itemSnapshots,
        fulfillmentType: normalizedFulfillment,
        deliveryLocation: normalizedFulfillment === 'DELIVERY' ? deliveryLocation.trim() : outlet.location,
        specialInstructions: String(specialInstructions || '').trim(),
        totalAmount,
        currency: 'EGP',
        paymentMethod: 'GATEWAY',
        paymentStatus: 'PAID',
        stripePaymentIntentId: `pi_sandbox_${Date.now()}`,
        cardLast4: safeLast4,
        cardBrand: safeBrand,
        paidAt,
        status: 'PLACED',
        statusHistory: [{ status: 'PLACED', updatedBy: req.user.id, note: `Paid via ${safeBrand} ending in ${safeLast4}` }]
      });

      emitToUser(outlet.chefUser, 'foodOrder:new', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        outletName: outlet.name,
        totalAmount: order.totalAmount,
        fulfillmentType: order.fulfillmentType
      });

      try {
        const customerUser = await User.findById(req.user.id).select('fullName').lean();
        const itemCount = itemSnapshots.reduce((sum, i) => sum + i.quantity, 0);
        const template = notificationTemplates.chefNewFoodOrder({
          orderNumber: order.orderNumber,
          customerName: customerUser?.fullName || null,
          itemCount,
          totalAmount: order.totalAmount,
          fulfillmentType: order.fulfillmentType,
          deliveryLocation: order.deliveryLocation,
        });
        await notificationService.notify({
          userId: outlet.chefUser,
          type: template.type,
          title: template.title,
          message: template.message,
          relatedEntity: { kind: 'FoodOrder', id: order._id },
          metadata: template.metadata,
        });
      } catch (notifyErr) {
        console.error('[foodOrderController] Chef GATEWAY notification failed:', notifyErr.message);
      }

      return successResponse(res, { order }, 'Food order paid via card sandbox and sent to kitchen.', 201);
    }

    // 3. Cash on Pickup / Delivery
    const order = await FoodOrder.create({
      customer: req.user.id,
      outlet: outlet._id,
      items: itemSnapshots,
      fulfillmentType: normalizedFulfillment,
      deliveryLocation: normalizedFulfillment === 'DELIVERY' ? deliveryLocation.trim() : outlet.location,
      specialInstructions: String(specialInstructions || '').trim(),
      totalAmount,
      currency: 'EGP',
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      status: 'PLACED',
      statusHistory: [{ status: 'PLACED', updatedBy: req.user.id, note: `Order placed (${normalizedFulfillment}) via CASH` }]
    });

    emitToUser(outlet.chefUser, 'foodOrder:new', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      outletName: outlet.name,
      totalAmount: order.totalAmount,
      fulfillmentType: order.fulfillmentType
    });

    try {
      const customerUser = await User.findById(req.user.id).select("fullName").lean();
      const itemCount = itemSnapshots.reduce((sum, i) => sum + i.quantity, 0);
      const template = notificationTemplates.chefNewFoodOrder({
        orderNumber: order.orderNumber,
        customerName: customerUser?.fullName || null,
        itemCount,
        totalAmount: order.totalAmount,
        fulfillmentType: order.fulfillmentType,
        deliveryLocation: order.deliveryLocation,
      });
      await notificationService.notify({
        userId: outlet.chefUser,
        type: template.type,
        title: template.title,
        message: template.message,
        relatedEntity: { kind: "FoodOrder", id: order._id },
        metadata: template.metadata,
      });
    } catch (notifyErr) {
      console.error( "[foodOrderController] Chef CASH notification failed:", notifyErr.message, );
    }

    return successResponse(res, { order }, 'Food order placed successfully', 201);
  } catch (err) {
    next(err);
  }
};

// POST /api/food-orders/:id/checkout — Retry Stripe Checkout on an unpaid order (mirrors extraHoursController.createCheckoutSession)
exports.createOrderCheckoutSession = async (req, res, next) => {
  try {
    const stripe = getStripe();
    if (!stripe) return errorResponse(res, 'The payment gateway is not configured on the server.', 503);

    const order = await FoodOrder.findById(req.params.id).populate('outlet', 'name');
    if (!order) return errorResponse(res, 'Food order not found.', 404);
    if (String(order.customer) !== String(req.user.id)) return errorResponse(res, 'Forbidden', 403);
    if (order.paymentStatus === 'PAID') return errorResponse(res, 'This food order has already been paid.', 400);
    if (order.status === 'CANCELLED') return errorResponse(res, 'Cannot pay for a cancelled order.', 400);

    const clientOrigin = req.headers.origin || process.env.CLIENT_URL || 'http://localhost:5173';
    const session = await buildStripeCheckoutForOrder(stripe, order, order.outlet?.name || 'Campus Cafe', clientOrigin);

    return successResponse(res, { url: session.url, checkoutUrl: session.url, sessionId: session.id }, 'Stripe checkout page created.');
  } catch (err) {
    next(err);
  }
};

// GET /api/food-orders/checkout/:sessionId/confirm — Idempotent Stripe confirmation (mirrors extraHoursController.confirmCheckoutSession)
exports.confirmOrderCheckoutSession = async (req, res, next) => {
  try {
    const stripe = getStripe();
    if (!stripe) return errorResponse(res, 'The payment gateway is not configured on the server.', 503);

    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId, {
      expand: ['payment_intent.latest_charge']
    });
    const foodOrderId = session?.metadata?.foodOrderId;
    if (!foodOrderId) return errorResponse(res, 'This payment session is not linked to a food order.', 400);

    const order = await FoodOrder.findById(foodOrderId).populate('outlet');
    if (!order) return errorResponse(res, 'Food order not found.', 404);
    if (String(order.customer) !== String(req.user.id)) return errorResponse(res, 'Forbidden', 403);

    // Idempotent: safe if page is refreshed
    if (order.paymentStatus === 'PAID') {
      return successResponse(res, { order }, 'Payment already confirmed.');
    }

    if (session.payment_status !== 'paid') {
      return errorResponse(res, 'The payment was not completed. No charge was made. You can try again.', 402);
    }

    const charge = session.payment_intent && session.payment_intent.latest_charge;
    const card = charge && charge.payment_method_details && charge.payment_method_details.card;
    const last4 = card ? card.last4 : undefined;
    const brand = card ? `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)} (Stripe test)` : 'Card (Stripe test)';

    order.paymentMethod = 'STRIPE';
    order.paymentStatus = 'PAID';
    order.stripeSessionId = session.id;
    order.stripePaymentIntentId = (session.payment_intent && session.payment_intent.id) || session.id;
    order.cardLast4 = last4;
    order.cardBrand = brand;
    order.paidAt = new Date();
    order.statusHistory.push({
      status: order.status,
      updatedBy: req.user.id,
      note: `Payment received through Stripe${last4 ? ` (${brand} •••• ${last4})` : ''}`
    });
    await order.save();

    if (order.outlet?.chefUser) {
      emitToUser(order.outlet.chefUser, 'foodOrder:new', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        outletName: order.outlet.name,
        totalAmount: order.totalAmount,
        fulfillmentType: order.fulfillmentType
      });
      try {
        const customerUser = await User.findById(req.user.id).select('fullName').lean();
        const itemCount = (order.items || []).reduce((sum, i) => sum + i.quantity, 0);
        const template = notificationTemplates.chefNewFoodOrder({
          orderNumber: order.orderNumber,
          customerName: customerUser?.fullName || null,
          itemCount,
          totalAmount: order.totalAmount,
          fulfillmentType: order.fulfillmentType,
          deliveryLocation: order.deliveryLocation,
        });
        await notificationService.notify({
          userId: order.outlet.chefUser._id || order.outlet.chefUser,
          type: template.type,
          title: template.title,
          message: template.message,
          relatedEntity: { kind: 'FoodOrder', id: order._id },
          metadata: template.metadata,
        });
      } catch (notifyErr) {
        console.error('[foodOrderController] Chef STRIPE notification failed:', notifyErr.message);
      }
    }

    return successResponse(res, { order }, 'Payment received through Stripe. Order sent to kitchen.');
  } catch (err) {
    next(err);
  }
};

// F-5: Advisor / Staff — Cancel a PLACED order before the Chef accepts it
exports.cancelOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return errorResponse(res, 'Invalid order id', 400);
    }
    const order = await FoodOrderService.cancelOrder(id, req);
    return successResponse(res, order, 'Food order cancelled successfully');
  } catch (err) {
    if (err.statusCode) return errorResponse(res, err.message, err.statusCode);
    next(err);
  }
};

// F-6: Chef / Cafe — incoming orders + status transitions
exports.getIncomingOrders = async (req, res, next) => {
  try {
    let statuses = req.query.status;
    if (typeof statuses === 'string') {
      statuses = statuses.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (!Array.isArray(statuses)) statuses = [];

    const result = await FoodOrderService.getIncomingOrders(req.user.id, {
      statuses,
      history: req.query.history === 'true' || req.query.history === '1',
      page: req.query.page,
      limit: req.query.limit,
    });
    return successResponse(res, result, 'Incoming orders fetched successfully');
  } catch (err) {
    if (err.statusCode) return errorResponse(res, err.message, err.statusCode);
    next(err);
  }
};

exports.updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return errorResponse(res, 'Invalid order id', 400);
    }

    const { status, estimatedMinutes, reason } = req.body || {};
    const result = await FoodOrderService.updateOrderStatus(req.user.id, id, {
      nextStatus: status,
      estimatedMinutes,
      reason,
    });
    return successResponse(res, result, `Order moved to ${result.order.status}`);
  } catch (err) {
    if (err.statusCode) return errorResponse(res, err.message, err.statusCode);
    next(err);
  }
};

// F-7: Advisor / Staff — Track active order
// exports.getActiveOrder = async (req, res, next) => {
//   try {
//     const order = await FoodOrderService.getActiveOrder(req);
//     return successResponse(res, { activeOrder: order }, order ? 'Active order fetched' : 'No active order');
//   } catch (err) {
//     next(err);
//   }
// };

// F-7: Advisor / Staff — Past order history (paginated)
exports.getOrderHistory = async (req, res, next) => {
  try {
    const result = await FoodOrderService.getOrderHistory(req);
    return successResponse(res, result, 'Order history fetched');
  } catch (err) {
    next(err);
  }
};

exports.getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) return errorResponse(res, 'Invalid order id', 400);

    const order = await FoodOrder.findById(id).populate('outlet', 'name location');
    if (!order) return errorResponse(res, 'Food order not found.', 404);
    if (String(order.customer) !== String(req.user.id)) {
      return errorResponse(res, 'Forbidden: You can only view your own orders', 403);
    }
    return successResponse(res, order, 'Order fetched');
  } catch (err) {
    next(err);
  }
};

// F-4: Advisor / Staff — View a specific outlet's menu outside of the ordering flow (works even if closed)
exports.getOutletMenuById = async (req, res, next) => {
  try {
    const { outletId } = req.params;
    if (!String(outletId).match(/^[0-9a-fA-F]{24}$/)) {
      return errorResponse(res, 'Invalid outlet id', 400);
    }

    const outlet = await FoodOutlet.findById(outletId)
      .select('name location operatingHours isOpen supportsDelivery menuItems')
      .lean();

    if (!outlet) {
      return errorResponse(res, 'Campus food outlet not found.', 404);
    }

    const formatted = {
      ...outlet,
      menuItems: (outlet.menuItems || []).filter(
        (item) => String(item.outletId || outlet._id) === String(outlet._id)
      ),
    };

    return successResponse(res, formatted, 'Outlet menu fetched successfully');
  } catch (err) {
    next(err);
  }
};