const mongoose = require('mongoose');

const orderItemSnapshotSchema = new mongoose.Schema({
  menuItemId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  subtotal: {
    type: Number,
    required: true,
    min: 0
  }
}, { _id: false });

const statusHistorySchema = new mongoose.Schema({
  status: {
    type: String,
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  note: {
    type: String,
    default: ''
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const foodOrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  outlet: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FoodOutlet',
    required: true,
    index: true
  },
  items: {
    type: [orderItemSnapshotSchema],
    validate: [arr => arr.length > 0, 'Order must contain at least one item']
  },
  fulfillmentType: {
    type: String,
    enum: ['PICKUP', 'DELIVERY'],
    required: true
  },
  deliveryLocation: {
    type: String,
    trim: true,
    required: function () {
      return this.fulfillmentType === 'DELIVERY';
    }
  },
  specialInstructions: {
    type: String,
    trim: true,
    default: ''
  },
  totalAmount: {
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
    enum: ['STRIPE', 'GATEWAY', 'CASH'],
    required: true
  },
  paymentStatus: {
    type: String,
    enum: ['PENDING', 'PAID', 'REFUNDED', 'FAILED', 'CANCELLED', 'REJECTED'],
    default: 'PENDING'
  },
  // Stripe test-mode fields (card numbers and CVVs are never stored)
  stripeSessionId: {
    type: String,
    default: null,
    index: true
  },
  stripePaymentIntentId: {
    type: String,
    default: null
  },
  paidAt: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: [
      'PLACED',
      'RECEIVED',
      'PREPARING',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'COMPLETED',
      'CANCELLED',
      'REJECTED'
    ],
    default: 'PLACED',
    index: true
  },
  estimatedMinutes: {
    type: Number,
    default: null
  },
  estimatedReadyAt: {
    type: Date,
    default: null
  },
  cancellationReason: {
    type: String,
    trim: true,
    default: ''
  },
  cardLast4: {
    type: String,
    default: null
  },
  cardBrand: {
    type: String,
    default: null
  },
  statusHistory: [statusHistorySchema]
}, { timestamps: true });

foodOrderSchema.pre('save', function (next) {
  if (!this.orderNumber) {
    const suffix = Math.floor(100000 + Math.random() * 900000);
    this.orderNumber = `ORD-${suffix}`;
  }
  next();
});

module.exports = mongoose.model('FoodOrder', foodOrderSchema);