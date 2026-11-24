// Requirements: 22–27 — offering slots

const mongoose = require('mongoose');

const SLOT_TYPES = ['lecture', 'tutorial', 'lab'];
const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const positiveInt = {
  validator: Number.isInteger,
  message: '{PATH} must be a whole number.',
};

const courseSlotSchema = new mongoose.Schema(
  {
    offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    term: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true, index: true },
    type: { type: String, enum: SLOT_TYPES, required: true },
    groupNumber: { type: Number, required: true, min: 1, validate: positiveInt },
    day: { type: String, enum: DAYS, required: true },
    startTime: { type: String, required: true, match: TIME_REGEX },
    endTime: { type: String, required: true, match: TIME_REGEX },
    room: { type: String, required: true, trim: true, uppercase: true },
    instructor: { type: String, trim: true, default: '' },
    maxCapacity: { type: Number, required: true, min: 1, validate: positiveInt },
    assignedCount: { type: Number, default: 0, min: 0, validate: positiveInt },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

courseSlotSchema.virtual('remainingCapacity').get(function remaining() {
  return this.maxCapacity - this.assignedCount;
});

courseSlotSchema.pre('validate', function checkSlot(next) {
  if (this.assignedCount > this.maxCapacity) {
    this.invalidate('maxCapacity', 'Capacity cannot be lower than the assigned-student count.');
  }
  if (this.startTime && this.endTime && this.startTime >= this.endTime) {
    this.invalidate('endTime', 'End time must be after start time.');
  }
  next();
});

// A group can hold more than one slot of a type (one slot per 2 contact hours, see offeringService.slotsPerGroup),
// so this lookup index is not unique. The service caps how many each group gets.
courseSlotSchema.index({ offering: 1, type: 1, groupNumber: 1 });
// Fast room-conflict and instructor-conflict lookups within a term.
courseSlotSchema.index({ term: 1, day: 1, room: 1 });
courseSlotSchema.index({ term: 1, day: 1, instructor: 1 });

courseSlotSchema.statics.SLOT_TYPES = SLOT_TYPES;
courseSlotSchema.statics.DAYS = DAYS;
courseSlotSchema.statics.TIME_REGEX = TIME_REGEX;

module.exports = mongoose.model('CourseSlot', courseSlotSchema);