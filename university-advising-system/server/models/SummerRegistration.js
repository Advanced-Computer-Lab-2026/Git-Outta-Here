// Requirements: 135, 137, 138, 139, 140, 147, 148 — Summer course registrations and waiting list

const mongoose = require('mongoose');
const { SUMMER_REGISTRATION_STATUSES } = require('../constants/statuses');

// One document per student per offering; registering again after a release reuses it. A Waitlisted entry holds no
// seat. Pending_Payment and Paid entries hold one seat in every slot listed in `slots` (one group of the offering).
const SummerRegistrationSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    term: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true, index: true },
    courseOffering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    groupNumber: { type: Number, default: null },
    slots: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CourseSlot' }],
    creditHours: { type: Number, required: true, min: 1 },
    // EGP 800 per credit hour, EGP 1000 when the course was failed before. Fixed at registration and used for refunds.
    isRepeated: { type: Boolean, default: false },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: SUMMER_REGISTRATION_STATUSES, required: true },
    paymentDeadline: { type: Date, default: null },
    waitlistedAt: { type: Date, default: null },
    warningSentAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    paymentMethod: { type: String, enum: ['WALLET', 'GATEWAY', null], default: null },
    refundedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    closeReason: { type: String, default: null },
    scheduleFinalizedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

SummerRegistrationSchema.index({ student: 1, courseOffering: 1 }, { unique: true });
SummerRegistrationSchema.index({ status: 1, paymentDeadline: 1 });

module.exports = mongoose.model('SummerRegistration', SummerRegistrationSchema);
