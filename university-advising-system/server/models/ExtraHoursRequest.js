// Requirements: 83–88, 95, 96, 142–144 — extra credit hours requests

const mongoose = require('mongoose');
const { SETTLEMENT_STATUSES } = require('../constants/statuses');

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
    enum: ['AWAITING_ADVISOR', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'CANCELLED'],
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
    enum: [...SETTLEMENT_STATUSES, null],
    default: null
  },
  // Req. 60 — raised automatically for the courses taken with the bachelor project (they are extra hours);
  // kept in step with the draft by advisingService.syncBachelorExtraHours.
  bachelorCourses: {
    type: Boolean,
    default: false
  },
  // Reqs. 142–144 — an "add summer course request": it lets one course be taken above the Summer credit-hour limit. It is
  // sent by the student (AWAITING_ADVISOR), forwarded by the advisor (PENDING) and decided by the coordinator. It has
  // no settlement of its own and never counts toward regular extra-hour limits or financial records.
  isSummer: {
    type: Boolean,
    default: false
  },
  summerOffering: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CourseOffering'
  },
  studentReason: {
    type: String,
    trim: true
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
        'ADVISOR_FORWARDED',
        'ADVISOR_DECLINED',
        'EXPIRED',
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
