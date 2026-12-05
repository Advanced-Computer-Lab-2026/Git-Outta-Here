// Requirements: 91, 93, 94, 139 — extra-hours and Summer tuition payments

const mongoose = require('mongoose');

// Payment records for extra credit hours (Req. 91)
// Note: Per Req. 91 specifications, card numbers, CVVs, and gateway passwords are NEVER stored.
const PaymentSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true
  },
  extraHoursRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExtraHoursRequest',
    required: function requiresExtraHoursRequest() { return !this.summerRegistration; },
    index: true
  },
  // Req. 139 — set instead of extraHoursRequest for Summer tuition.
  summerRegistration: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SummerRegistration',
    index: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    default: 'EGP'
  },
  paymentMethod: {
    type: String,
    enum: ['WALLET', 'GATEWAY'],
    required: true
  },
  transactionReference: {
    type: String,
    required: true,
    unique: true
  },
  status: {
    type: String,
    enum: ['PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'],
    default: 'COMPLETED',
    index: true
  },
  gatewayMetadata: {
    sandbox: { type: Boolean, default: true },
    cardLast4: { type: String }, // Optional last 4 digits only for display, never full PAN or CVV
    cardBrand: { type: String },
    provider: { type: String }, // e.g. 'Stripe (test mode)'
    checkoutSessionId: { type: String }, // Stripe Checkout session, so a payment is never recorded twice
    authorizedAt: { type: Date, default: Date.now }
  },
  paidAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

module.exports = mongoose.model('Payment', PaymentSchema);
