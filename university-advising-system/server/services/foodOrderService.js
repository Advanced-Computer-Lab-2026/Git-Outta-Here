// Requirements: (food ordering — cancel before chef accepts)
const FoodOrder = require('../models/FoodOrder');
const FoodOutlet = require('../models/FoodOutlet');
const User = require('../models/User');
const notificationService = require('./notificationService');
const notificationTemplates = require('./notificationTemplates');
const { emitToUser } = require('../socket');
const { getStripe } = require('../utils/stripe'); 

const CANCEL_ROLES = ['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'];

const CHEF_TRANSITIONS = {
  PLACED: ['RECEIVED', 'REJECTED'],
  RECEIVED: ['PREPARING', 'REJECTED'],
  PREPARING: [
    // The next state depends on the fulfillment type — enforced separately.
    'READY_FOR_PICKUP',
    'OUT_FOR_DELIVERY',
    'REJECTED',
  ],
  READY_FOR_PICKUP: ['COMPLETED'],
  OUT_FOR_DELIVERY: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};

// Statuses that represent "still in the kitchen" — the chef can still reject from these.
const CHEF_REJECTABLE = ['PLACED', 'RECEIVED', 'PREPARING'];

// For the next-status menu the chef's UI shows.
const nextStatusesFor = (order) => {
  const allowed = CHEF_TRANSITIONS[order.status] || [];
  return allowed.filter((s) => {
    // READY_FOR_PICKUP only for PICKUP; OUT_FOR_DELIVERY only for DELIVERY
    if (s === 'READY_FOR_PICKUP') return order.fulfillmentType === 'PICKUP';
    if (s === 'OUT_FOR_DELIVERY') return order.fulfillmentType === 'DELIVERY';
    return true;
  });
};

const assertMayCancel = (req, order) => {
  if (!CANCEL_ROLES.includes(req.user.role)) {
    throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
  }
  // An advisor may only cancel their own orders. Coordinator/Admin may cancel any.
  if (String(order.customer) !== String(req.user.id)) {
    throw Object.assign(new Error('Forbidden: You can only cancel your own food orders'), { statusCode: 403 });
  }
};

const assertCancellable = (order) => {
  if (order.status !== 'PLACED') {
    throw Object.assign(
      new Error(`Order cannot be cancelled once its status is ${order.status}. Only PLACED orders can be cancelled.`),
      { statusCode: 409 }
    );
  }
};

// Returns { refunded: boolean, note: string } — never throws for a refund failure;
// the order is still cancelled and the failure is recorded in statusHistory.
const refundIfPaid = async (order) => {
  if (order.paymentStatus !== 'PAID') {
    return { refunded: false, note: `No refund needed (payment was ${order.paymentStatus})` };
  }

  if (order.paymentMethod === 'STRIPE') {
    const stripe = getStripe();
    if (!stripe) {
      return { refunded: false, note: 'Stripe is not configured on the server; refund pending' };
    }
    if (!order.stripePaymentIntentId) {
      return { refunded: false, note: 'Stripe payment intent missing; refund pending' };
    }
    try {
      await stripe.refunds.create({ payment_intent: order.stripePaymentIntentId });
      return { refunded: true, note: 'Stripe refund issued' };
    } catch (err) {
      return { refunded: false, note: `Stripe refund failed: ${err.message}` };
    }
  }

  // GATEWAY is the in-app sandbox — nothing is actually charged, so just mark it refunded.
  if (order.paymentMethod === 'GATEWAY') {
    return { refunded: true, note: 'Sandbox payment marked refunded' };
  }

  // CASH — nothing was captured; nothing to refund.
  return { refunded: false, note: 'Cash order cancelled; no money was captured' };
};

const cancelOrder = async (orderId, req) => {
  const order = await FoodOrder.findById(orderId).populate('outlet', 'chefUser name');
  if (!order) throw Object.assign(new Error('Food order not found.'), { statusCode: 404 });

  assertMayCancel(req, order);
  assertCancellable(order);

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';

  const refund = await refundIfPaid(order);
  const wasPaid = order.paymentStatus === 'PAID';
  if (refund.refunded && wasPaid) {
    order.paymentStatus = 'REFUNDED';
  }

  const refundSuffix = refund.note ? ` — ${refund.note}` : '';
  order.status = 'CANCELLED';
  order.cancellationReason = reason;
  order.statusHistory.push({
    status: 'CANCELLED',
    updatedBy: req.user.id,
    note: `Cancelled by ${req.user.role}${reason ? `: ${reason}` : ''}${refundSuffix}`,
  });
  await order.save();

  if (order.outlet?.chefUser) {
    // Persistent notification for the chef so it survives a page reload,
    // alongside the live Socket.IO event.
    try {
      const customerUser = await User.findById(order.customer).select('fullName').lean();
      const template = notificationTemplates.chefFoodOrderCancelled({
        orderNumber: order.orderNumber,
        customerName: customerUser?.fullName || null,
        reason,
      });
      await notificationService.notify({
        userId: order.outlet.chefUser,
        type: template.type,
        title: template.title,
        message: template.message,
        relatedEntity: { kind: 'FoodOrder', id: order._id },
        metadata: template.metadata,
      });
    } catch (notifyErr) {
      console.error('[foodOrderService] Chef cancellation notification failed:', notifyErr.message);
    }

    emitToUser(order.outlet.chefUser, 'foodOrder:cancelled', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      reason,
      refunded: refund.refunded,
    });
  }

  return order;
};

// Requirements: (food ordering — track active order + history)
const ACTIVE_STATUSES = ['PLACED', 'RECEIVED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'];
// All statuses an order can hold, in the order the FE filter lists them.
const ALL_STATUSES = [
  'PLACED', 'RECEIVED', 'PREPARING', 'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED', 'REJECTED',
];

// Fields the advisor tracking page reads — never leak stripePaymentIntentId, etc.
const TRACKING_PROJECTION = {
  orderNumber: 1,
  status: 1,
  fulfillmentType: 1,
  deliveryLocation: 1,
  specialInstructions: 1,
  items: 1,
  totalAmount: 1,
  currency: 1,
  paymentMethod: 1,
  paymentStatus: 1,
  cardBrand: 1,
  cardLast4: 1,
  estimatedMinutes: 1,
  estimatedReadyAt: 1,
  cancellationReason: 1,
  statusHistory: 1,
  paidAt: 1,
  createdAt: 1
};

// const getActiveOrder = async (req) => {
//   return FoodOrder.findOne({
//     customer: req.user.id,
//     status: { $in: ACTIVE_STATUSES }
//   })
//     .sort({ createdAt: -1 })
//     .populate('outlet', 'name location operatingHours supportsDelivery')
//     .select(TRACKING_PROJECTION)
//     .lean();
// };

const getOrderHistory = async (req) => {
  const page  = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip  = (page - 1) * limit;

  // ?status=CANCELLED or ?status=PLACED,PREPARING (case-insensitive, unknown values ignored).
  // No ?status= → every status.
  const requested = req.query.status
    ? String(req.query.status).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : [];
  const statuses = requested.length
    ? requested.filter((s) => ALL_STATUSES.includes(s))
    : ALL_STATUSES;

  const filter = {
    customer: req.user.id,
    status: { $in: statuses.length ? statuses : ALL_STATUSES },
  };

  const [items, total] = await Promise.all([
    FoodOrder.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('outlet', 'name location')
      .select(TRACKING_PROJECTION)
      .lean(),
    FoodOrder.countDocuments(filter),
  ]);

  return { items, total, page, pageSize: limit, totalPages: Math.ceil(total / limit) || 1 };
};

// ─── Chef-facing service functions ────────────────────────────────────────

// Resolve the chef's assigned outlet — used by every chef endpoint.
// Throws 404 if the chef has no outlet (mirrors getMyChefOutlet in the controller).
const getChefOutlet = async (chefUserId) => {
  const outlet = await FoodOutlet.findOne({ chefUser: chefUserId });
  if (!outlet) {
    throw Object.assign(
      new Error('No food outlet is assigned to this Chef/Cafe account.'),
      { statusCode: 404 }
    );
  }
  return outlet;
};

// List incoming orders for the chef's outlet.
const getIncomingOrders = async (chefUserId, { statuses, history, page = 1, limit = 20 } = {}) => {
  const outlet = await getChefOutlet(chefUserId);

  const filter = { outlet: outlet._id };

  if (Array.isArray(statuses) && statuses.length) {
    // Explicit status filter always wins.
    filter.status = { $in: statuses };
  } else if (history) {
    // History view: every status, including terminal ones.
    filter.status = { $in: ALL_STATUSES };
  } else {
    // Kitchen queue (default): only in-flight orders.
    filter.status = { $in: ['PLACED', 'RECEIVED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'] };
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));

  const [items, total] = await Promise.all([
    FoodOrder.find(filter)
      .sort({ createdAt: history ? -1 : 1 })   // newest first in history, oldest first in the kitchen queue
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('customer', 'fullName email')
      .lean(),
    FoodOrder.countDocuments(filter),
  ]);

  return {
    items,
    total,
    page: safePage,
    pageSize: safeLimit,
    totalPages: Math.ceil(total / safeLimit) || 1,
    outlet: { _id: outlet._id, name: outlet.name, isOpen: outlet.isOpen },
  };
};

// The core state-transition function. Every chef action goes through here.
// estimatedMinutes is required only on PREPARING (when the kitchen starts cooking).
const updateOrderStatus = async (chefUserId, orderId, { nextStatus, estimatedMinutes, reason }) => {
  const outlet = await getChefOutlet(chefUserId);

  const order = await FoodOrder.findOne({ _id: orderId, outlet: outlet._id });
  if (!order) {
    throw Object.assign(new Error('Food order not found.'), { statusCode: 404 });
  }

  if (!nextStatus) {
    throw Object.assign(new Error('A next status is required.'), { statusCode: 400 });
  }
  if (!CHEF_TRANSITIONS[order.status] || !CHEF_TRANSITIONS[order.status].includes(nextStatus)) {
    throw Object.assign(
      new Error(
        `Cannot move an order from ${order.status} to ${nextStatus}. Allowed: ${
          nextStatusesFor(order).join(', ') || 'none'
        }.`
      ),
      { statusCode: 409 }
    );
  }

  if (nextStatus === 'READY_FOR_PICKUP' && order.fulfillmentType !== 'PICKUP') {
    throw Object.assign(new Error('READY_FOR_PICKUP is only valid for PICKUP orders.'), { statusCode: 400 });
  }
  if (nextStatus === 'OUT_FOR_DELIVERY' && order.fulfillmentType !== 'DELIVERY') {
    throw Object.assign(new Error('OUT_FOR_DELIVERY is only valid for DELIVERY orders.'), { statusCode: 400 });
  }

  // ── REJECT branch: refund then flip to REJECTED, then notify the customer ─
  if (nextStatus === 'REJECTED') {
    if (!CHEF_REJECTABLE.includes(order.status)) {
      throw Object.assign(
        new Error(`An order that is ${order.status} can no longer be rejected.`),
        { statusCode: 409 }
      );
    }

    const refund = await refundIfPaid(order);
    if (refund.refunded && order.paymentStatus === 'PAID') {
      order.paymentStatus = 'REFUNDED';
    }

    order.status = 'REJECTED';
    order.cancellationReason =
      (typeof reason === 'string' && reason.trim().slice(0, 500)) ||
      'Rejected by the Chef/Cafe';
    order.statusHistory.push({
      status: 'REJECTED',
      updatedBy: chefUserId,
      note: `Rejected by CHEF${order.cancellationReason ? `: ${order.cancellationReason}` : ''}`,
    });
    if (refund.note) {
      order.statusHistory.push({
        status: 'REJECTED',
        updatedBy: chefUserId,
        note: refund.note,
      });
    }
    await order.save();

    // Notify the ordering user: the order was rejected (and whether the
    // payment was refunded). Wrapped so a notification failure never rolls
    // back the rejection.
    try {
      const template = notificationTemplates.customerFoodOrderRejected({
        orderNumber: order.orderNumber,
        outletName: outlet.name,
        reason: order.cancellationReason,
        refunded: refund.refunded,
      });
      await notificationService.notify({
        userId: order.customer,
        type: template.type,
        title: template.title,
        message: template.message,
        relatedEntity: { kind: 'FoodOrder', id: order._id },
        metadata: template.metadata,
      });
    } catch (notifyErr) {
      console.error('[foodOrderService] Rejection notification failed:', notifyErr.message);
    }

    emitToUser(order.customer, 'foodOrder:statusChanged', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      status: 'REJECTED',
      refunded: refund.refunded,
      reason: order.cancellationReason,
    });

    return { order, refund };
  }

  // ── PREPARING branch: require + store the estimate ───────────────────────
  if (nextStatus === 'PREPARING') {
    const mins = Number(estimatedMinutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      throw Object.assign(
        new Error('An estimated completion time in minutes is required when starting preparation.'),
        { statusCode: 400 }
      );
    }
    order.estimatedMinutes = Math.floor(mins);
    order.estimatedReadyAt = new Date(Date.now() + order.estimatedMinutes * 60 * 1000);
  }

  // ── Normal forward transition ────────────────────────────────────────────
  order.status = nextStatus;
  order.statusHistory.push({
    status: nextStatus,
    updatedBy: chefUserId,
    note:
      nextStatus === 'PREPARING'
        ? `Preparing — estimated ${order.estimatedMinutes} min`
        : `Status set to ${nextStatus} by CHEF`,
  });
  await order.save();

  // Notify the ordering user about the transition.
  try {
    const common = { orderNumber: order.orderNumber, outletName: outlet.name };
    let template = null;
    if (nextStatus === 'RECEIVED') {
      template = notificationTemplates.customerFoodOrderAccepted(common);
    } else if (nextStatus === 'PREPARING') {
      template = notificationTemplates.customerFoodOrderPreparing({
        ...common,
        estimatedMinutes: order.estimatedMinutes,
        estimatedReadyAt: order.estimatedReadyAt,
      });
    } else if (nextStatus === 'READY_FOR_PICKUP') {
      template = notificationTemplates.customerFoodOrderReadyForPickup({
        ...common,
        deliveryLocation: order.deliveryLocation,
      });
    } else if (nextStatus === 'OUT_FOR_DELIVERY') {
      template = notificationTemplates.customerFoodOrderOutForDelivery({
        ...common,
        deliveryLocation: order.deliveryLocation,
      });
    } else if (nextStatus === 'COMPLETED') {
      template = notificationTemplates.customerFoodOrderCompleted(common);
    }

    if (template) {
      await notificationService.notify({
        userId: order.customer,
        type: template.type,
        title: template.title,
        message: template.message,
        relatedEntity: { kind: 'FoodOrder', id: order._id },
        metadata: template.metadata,
      });
    }
  } catch (notifyErr) {
    console.error('[foodOrderService] Status notification failed:', notifyErr.message);
  }

  emitToUser(order.customer, 'foodOrder:statusChanged', {
    orderId: order._id,
    orderNumber: order.orderNumber,
    status: nextStatus,
    ...(nextStatus === 'PREPARING' && {
      estimatedMinutes: order.estimatedMinutes,
      estimatedReadyAt: order.estimatedReadyAt,
    }),
  });

  return { order };
};

module.exports = {
  cancelOrder,
//   getActiveOrder,
  getOrderHistory,
  getChefOutlet,
  getIncomingOrders,
  updateOrderStatus,
  CHEF_TRANSITIONS,
  CHEF_REJECTABLE,
  nextStatusesFor,
  ALL_STATUSES,
};