// const mongoose = require('mongoose');

// // Senior exit exam registration and completion record
// const ExitExamRequestSchema = new mongoose.Schema({
//   name: { type: String, trim: true },
//   status: { type: String, default: 'ACTIVE' },
//   metadata: { type: mongoose.Schema.Types.Mixed },
// }, { timestamps: true });

// module.exports = mongoose.model('ExitExamRequest', ExitExamRequestSchema);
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