const mongoose = require('mongoose');

const AcademicRecordSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true
  },
  grade: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['COMPLETED', 'CURRENT', 'FAILED'],
    required: true
  },
  semester: {
    type: Number,
    min: 1
  },
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicTerm'
  },
}, { timestamps: true });

// Ensure a student cannot have multiple records for the same course in the same status/semester
AcademicRecordSchema.index({ student: 1, course: 1, status: 1 }, { unique: true });

module.exports = mongoose.model('AcademicRecord', AcademicRecordSchema);
