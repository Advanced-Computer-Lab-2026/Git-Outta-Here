// Requirements: 89, 91, 93, 135, 139 — Summer tuition payments by wallet or card, and wallet refunds

const mongoose = require('mongoose');
const SummerRegistration = require('../models/SummerRegistration');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const Payment = require('../models/Payment');
const ServiceError = require('../utils/serviceError');
const { getStripe } = require('../utils/stripe');
const rules = require('./summerRules');
const registrationService = require('./summerRegistrationService');
const notices = require('./summerNotificationService');
const templates = require('./notificationTemplates');

const reference = (prefix) => `${prefix}-${Date.now()}-${new mongoose.Types.ObjectId().toString().slice(-6).toUpperCase()}`;

/** The student's registration, still waiting for payment inside its hold. */
async function payableRegistration(student, registrationId, session = null, now = new Date()) {
  if (!mongoose.Types.ObjectId.isValid(registrationId)) throw new ServiceError(400, 'A valid registration id is required.');
  const registration = await SummerRegistration.findOne({ _id: registrationId, student: student._id })
    .populate('course', 'courseCode courseName creditHours')
    .populate('term', 'name')
    .session(session);
  if (!registration) throw new ServiceError(404, 'Summer registration not found.');
  if (registration.status === 'Paid') throw new ServiceError(409, 'This course has already been paid.');
  if (registration.status !== 'Pending_Payment') throw new ServiceError(409, 'This registration holds no seat to pay for.');
  if (registration.paymentDeadline <= now) throw new ServiceError(409, 'The seat hold has ended. Register again while seats remain.');
  return registration;
}

/** Adds money to a student's wallet (the wallet is keyed by the User) and records the ledger entry. */
async function creditWallet(userId, amount, description, metadata, session) {
  const wallet = await Wallet.findOneAndUpdate(
    { student: userId },
    { $inc: { balance: amount } },
    { new: true, upsert: true, session, setDefaultsOnInsert: true }
  );
  await WalletTransaction.create([{
    wallet: wallet._id, amount, type: 'refund', relatedRequest: description, resultingBalance: wallet.balance, metadata,
  }], { session });
  return wallet;
}

// Req. 139
async function payWithWallet(userId, registrationId) {
  const student = await rules.requireAdvisingStudent(userId);
  const result = await registrationService.inTransaction(async (session) => {
    const registration = await payableRegistration(student, registrationId, session);
    const wallet = await Wallet.findOneAndUpdate(
      { student: student.user, status: 'ACTIVE', balance: { $gte: registration.amount } },
      { $inc: { balance: -registration.amount } },
      { new: true, session }
    );
    if (!wallet) throw new ServiceError(400, 'Your wallet balance is not enough for this payment.');
    const description = `Summer Tuition Payment: ${registration.course.courseCode} (${registration.term.name})`;
    await WalletTransaction.create([{
      wallet: wallet._id,
      amount: registration.amount,
      type: 'debit',
      relatedRequest: description,
      resultingBalance: wallet.balance,
      metadata: { summerRegistration: registration._id },
    }], { session });
    const [payment] = await Payment.create([{
      student: student._id,
      summerRegistration: registration._id,
      amount: registration.amount,
      paymentMethod: 'WALLET',
      transactionReference: reference('SUM'),
    }], { session });
    Object.assign(registration, { status: 'Paid', paidAt: payment.paidAt, paymentMethod: 'WALLET', paymentDeadline: null });
    await registration.save({ session });
    return { registration, payment, walletBalance: wallet.balance };
  });
  await notices.toStudent(student._id, templates.summerPaymentReceived({
    courseCode: result.registration.course.courseCode, amount: result.registration.amount, method: 'WALLET',
  }));
  return result;
}

const requireStripe = () => {
  const stripe = getStripe();
  if (!stripe) throw new ServiceError(503, 'The payment gateway is not configured on the server.');
  return stripe;
};

// Req. 139 — the same Stripe Checkout flow as extra hours (Req. 91).
async function createCheckout(userId, registrationId) {
  const stripe = requireStripe();
  const student = await rules.requireAdvisingStudent(userId);
  const registration = await payableRegistration(student, registrationId);
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'egp',
        unit_amount: Math.round(registration.amount * 100),
        product_data: { name: `Summer course ${registration.course.courseCode} (${registration.creditHours} credit hours)` },
      },
    }],
    metadata: { summerRegistrationId: String(registration._id) },
    success_url: `${clientUrl}/student/transactions?summer_session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl}/student/transactions?summer_cancelled=1`,
  });
  return { url: session.url, sessionId: session.id };
}

const cardDetails = (session) => {
  const card = session.payment_intent?.latest_charge?.payment_method_details?.card;
  return {
    cardLast4: card?.last4,
    cardBrand: card ? `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)} (Stripe test)` : 'Card (Stripe test)',
  };
};

/**
 * Req. 139 — called when Stripe sends the student back. A paid session pays the seat if it is still held; if the
 * seat was released or the course cancelled meanwhile, the money goes to the wallet instead. Safe to call twice.
 */
async function confirmCheckout(userId, sessionId) {
  const stripe = requireStripe();
  const student = await rules.requireAdvisingStudent(userId);
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.latest_charge'] });
  const registrationId = session?.metadata?.summerRegistrationId;
  if (!registrationId) throw new ServiceError(400, 'This payment session is not linked to a Summer registration.');

  const existing = await Payment.findOne({ 'gatewayMetadata.checkoutSessionId': session.id });
  if (existing) {
    if (String(existing.student) !== String(student._id)) throw new ServiceError(403, 'This payment is not yours.');
    return { payment: existing, creditedToWallet: existing.status === 'REFUNDED' };
  }

  const registration = await SummerRegistration.findOne({ _id: registrationId, student: student._id })
    .populate('course', 'courseCode');
  if (!registration) throw new ServiceError(404, 'Summer registration not found.');
  if (session.payment_status !== 'paid') {
    throw new ServiceError(402, 'The payment was not completed. No charge was made. You can try again.');
  }

  // What Stripe charged, which is the registration's price when the session was created.
  const amount = Number.isFinite(session.amount_total) ? session.amount_total / 100 : registration.amount;
  const { cardLast4, cardBrand } = cardDetails(session);

  const outcome = await registrationService.inTransaction(async (dbSession) => {
    // A hold that ran out but was not released yet still has its seat, so the payment takes it.
    const held = await SummerRegistration.findOne({ _id: registration._id, status: 'Pending_Payment' }).session(dbSession);
    const [payment] = await Payment.create([{
      student: student._id,
      summerRegistration: registration._id,
      amount,
      paymentMethod: 'GATEWAY',
      transactionReference: session.payment_intent?.id || session.id,
      status: held ? 'COMPLETED' : 'REFUNDED',
      gatewayMetadata: { sandbox: !session.livemode, provider: 'Stripe (test mode)', checkoutSessionId: session.id, cardLast4, cardBrand },
    }], { session: dbSession });
    if (held) {
      Object.assign(held, { status: 'Paid', paidAt: payment.paidAt, paymentMethod: 'GATEWAY', paymentDeadline: null });
      await held.save({ session: dbSession });
    } else {
      await creditWallet(student.user, amount, `Summer Tuition Refund: ${registration.course.courseCode}`, { summerRegistration: registration._id }, dbSession);
    }
    return { payment, creditedToWallet: !held };
  });

  const { courseCode } = registration.course;
  await notices.toStudent(student._id, outcome.creditedToWallet
    ? templates.summerLatePaymentCredited({ courseCode, amount })
    : templates.summerPaymentReceived({ courseCode, amount, method: 'GATEWAY' }));
  return outcome;
}

// Req. 139 — what the Payments page lists: seats waiting for payment, and the wallet balance.
async function pendingPayments(userId, now = new Date()) {
  const student = await rules.requireAdvisingStudent(userId);
  const [pending, wallet, cardPayments] = await Promise.all([
    SummerRegistration.find({ student: student._id, status: 'Pending_Payment', paymentDeadline: { $gt: now } })
      .populate('course', 'courseCode courseName creditHours')
      .populate('term', 'name')
      .sort({ paymentDeadline: 1 })
      .lean(),
    Wallet.findOne({ student: student.user }).lean(),
    // Card payments never touch the wallet, so the Payments page lists them from here.
    Payment.find({ student: student._id, summerRegistration: { $ne: null }, paymentMethod: 'GATEWAY' })
      .populate({ path: 'summerRegistration', populate: [{ path: 'course', select: 'courseCode' }, { path: 'term', select: 'name' }] })
      .sort({ paidAt: -1 })
      .lean(),
  ]);
  return {
    walletBalance: wallet?.balance || 0,
    cardPayments: cardPayments.map((p) => ({
      id: p._id,
      date: p.paidAt,
      amount: p.amount,
      courseCode: p.summerRegistration?.course?.courseCode,
      term: p.summerRegistration?.term?.name,
    })),
    pending: pending.map((r) => ({
      id: r._id,
      term: r.term?.name,
      course: r.course,
      creditHours: r.creditHours,
      amount: r.amount,
      isRepeated: r.isRepeated,
      paymentDeadline: r.paymentDeadline,
    })),
  };
}

module.exports = { payWithWallet, createCheckout, confirmCheckout, pendingPayments, creditWallet };
