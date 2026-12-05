// Requirements: 133, 135, 136 – summer registration
const mongoose = require('mongoose');

const SummerRegistrationSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    courseOffering: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseOffering',
      required: true,
    },
    // FIX: missing `{`
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseSlot',
    },
    // FIX: missing `{`
    status: {
      type: String,
      enum: ['Pending_Payment', 'Paid', 'Cancelled', 'Refunded'],
      default: 'Pending_Payment',
      required: true,
    },
    paymentDeadline: {
      type: Date,
      required: true,
    },
    paidAt: { type: Date },
    refundedAt: { type: Date },
    // FIX: missing `{`
    paymentMethod: {
      type: String,
      enum: ['wallet', 'deferred'],
      default: null,
    },
  },
  { timestamps: true }
);

// One seat per student per offering
SummerRegistrationSchema.index(
  { student: 1, courseOffering: 1 },
  { unique: true }
);
// Fast cron queries
SummerRegistrationSchema.index({ status: 1, paymentDeadline: 1 });

module.exports = mongoose.model(
  'SummerRegistration',
  SummerRegistrationSchema
);