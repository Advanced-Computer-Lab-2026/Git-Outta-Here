// Requirements: 40–48 — slot-change requests

const mongoose = require('mongoose');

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
  term: { type: String, trim: true },
  preferenceNote: { type: String },
  status: { 
    type: String, 
    enum: ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Expired'],
    default: 'Pending' 
  },
  advisorResponse: { type: String },
  replacementSlot: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseSlot' },
  previousSlot: { type: SlotSnapshotSchema, default: undefined }
}, { timestamps: true });

module.exports = mongoose.model('SlotChangeRequest', SlotChangeRequestSchema);