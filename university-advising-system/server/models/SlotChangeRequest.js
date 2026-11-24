// Requirements: 40–48 — slot-change requests

const mongoose = require('mongoose');
const { SLOT_CHANGE_STATUSES } = require('../constants/statuses');

const SlotSnapshotSchema = new mongoose.Schema({
  slotId: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseSlot' },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering' },
  groupNumber: Number,
  day: String,
  startTime: String,
  endTime: String,
  room: String,
  maxCapacity: Number,
  assignedCount: Number,
}, { _id: false });

const SlotChangeRequestSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  courseCode: { type: String, required: true },
  componentType: { type: String, enum: ['lecture', 'tutorial', 'lab'], required: true },
  currentGroup: { type: String, required: true },
  // The one slot of the student's schedule the request is about (a course component can have several slots). Older
  // requests have none and are matched by course, component and group.
  slotId: { type: String },
  slotDay: { type: String },
  slotStartTime: { type: String },
  term: { type: String, trim: true },
  preferenceNote: { type: String },
  status: { 
    type: String, 
    enum: SLOT_CHANGE_STATUSES,
    default: 'Pending' 
  },
  advisorResponse: { type: String },
  replacementSlot: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseSlot' },
  previousSlot: { type: SlotSnapshotSchema, default: undefined }
}, { timestamps: true });

module.exports = mongoose.model('SlotChangeRequest', SlotChangeRequestSchema);