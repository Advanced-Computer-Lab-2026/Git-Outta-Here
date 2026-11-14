// const mongoose = require('mongoose');

// // Overload credit hour petition with coordinator approval status
// const ExtraHoursRequestSchema = new mongoose.Schema({
//   name: { type: String, trim: true },
//   status: { type: String, default: 'ACTIVE' },
//   metadata: { type: mongoose.Schema.Types.Mixed },
// }, { timestamps: true });

// module.exports = mongoose.model('ExtraHoursRequest', ExtraHoursRequestSchema);
const mongoose = require('mongoose');

const RequestedCourseSchema = new mongoose.Schema({
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  courseCode: { type: String, required: true },
  courseName: { type: String, required: true },
  creditHours: { type: Number, required: true, min: 1 },
  isRepeated: { type: Boolean, required: true, default: false } // Determines EGP 1000 vs EGP 800 price per hour
}, { _id: false });

const ExtraHoursRequestSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true
  },
  advisor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',
    required: true,
    index: true
  },
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicTerm',
    required: true
  },
  courses: {
    type: [RequestedCourseSchema],
    required: true,
    validate: [(v) => v.length > 0, 'At least one course must be requested.']
  },
  requestedCreditHours: {
    type: Number,
    required: true,
    min: 1
  },
  itemizedCost: {
    totalHours: { type: Number, required: true },
    subtotals: [{
      courseCode: String,
      creditHours: Number,
      pricePerHour: Number,
      subtotal: Number
    }],
    totalCost: { type: Number, required: true }
  },
  status: {
    type: String,
    enum: ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'CANCELLED'],
    default: 'PENDING',
    index: true
  },
  coordinatorResponse: {
    type: String,
    trim: true
  },
  settlementOption: {
    type: String,
    enum: ['WALLET', 'GATEWAY', 'INSTALLMENT', 'PENDING'],
    default: 'PENDING'
  },
  settlementStatus: {
    type: String,
    enum: ['UNSETTLED', 'AWAITING_PAYMENT', 'PAID', 'DEFERRED', 'REFUNDED', 'CANCELLED'],
    default: 'UNSETTLED'
  },
  isApplied: {
    type: Boolean,
    default: false
  },
  appliedAt: {
    type: Date
  },
  refundHistory: [{
    refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    refundedAt: { type: Date, default: Date.now },
    type: { type: String, enum: ['WALLET_REFUND', 'DEFERRED_CANCEL'] },
    notes: String
  }],
  // Req. 120 — cancellation/withdrawal audit. A cancelled request with a
  // PAID/DEFERRED settlement stays in that settlement state until a coordinator
  // runs the reversal, which is what makes it appear as pending financial work.
  cancellationReason: { type: String, trim: true },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancelledAt: { type: Date },
  decisionHistory: [{
    action: {
      type: String,
      enum: [
        'SUBMITTED',
        'COORDINATOR_APPROVED',
        'COORDINATOR_REJECTED',
        'AWAITING_PAYMENT_CHOICE',
        'PAID_WALLET',
        'PAID_GATEWAY',
        'DEFERRED_TO_INSTALLMENT',
        'HOURS_ACTIVATED',
        'PAYMENT_FAILED',
        'WITHDRAWN',
        'CANCELLED',
        'REFUNDED'
      ],
      required: true
    },
    status: { type: String, required: true },
    actor: {
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      role: { type: String },
      name: { type: String }
    },
    timestamp: { type: Date, default: Date.now },
    note: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed }
  }]
}, { timestamps: true });

module.exports = mongoose.model('ExtraHoursRequest', ExtraHoursRequestSchema);
