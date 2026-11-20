// Requirements: 108, 109, 115 — exit-exam requests

const mongoose = require('mongoose');

const ExitExamRequestSchema = new mongoose.Schema({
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
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true
  },
  courseCode: { type: String, required: true },
  reason: {
    type: String,
    required: true,
    trim: true
  },
  status: {
    type: String,
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
    index: true
  },
  coordinatorResponse: {
    type: String,
    trim: true
  }
}, { timestamps: true });

module.exports = mongoose.model('ExitExamRequest', ExitExamRequestSchema);