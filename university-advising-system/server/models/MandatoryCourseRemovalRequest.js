// Requirements: 64–69 — mandatory-course removal requests

const mongoose = require('mongoose');

// Petition to drop or replace a mandatory curriculum requirement
const MandatoryCourseRemovalRequestSchema = new mongoose.Schema({
  // name: { type: String, trim: true },
  // status: { type: String, default: 'ACTIVE' },
  // metadata: { type: mongoose.Schema.Types.Mixed },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true,
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true,
  },
  reason: {
    type: String,
    trim: true,
  },
  status: {
    type: String,
    // EXPIRED: still pending when an advising deadline passed (services/removalRequestExpiryService.js).
    enum: ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'],
    default: 'PENDING',
  },
  advisor:  { 
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',  
    index: true 
  },
  responseNote: {
    type: String,
    trim: true,
  },
  submittedAt: { 
    type: Date, 
    default: Date.now, 
    index: true 
  },
  respondedAt: { type: Date },
  respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // An approved removal stays APPROVED for history. When the course is put back on the mandatory
  // list, restoredAt/restoredBy are set and the removal no longer applies.
  restoredAt: { type: Date, default: null },
  restoredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
  },
}, { timestamps: true });

module.exports = mongoose.model('MandatoryCourseRemovalRequest', MandatoryCourseRemovalRequestSchema);
