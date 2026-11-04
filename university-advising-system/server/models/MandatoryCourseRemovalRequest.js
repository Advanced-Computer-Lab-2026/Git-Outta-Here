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
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
  },
  responseNote: {
    type: String,
    trim: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
  },
}, { timestamps: true });

module.exports = mongoose.model('MandatoryCourseRemovalRequest', MandatoryCourseRemovalRequestSchema);
