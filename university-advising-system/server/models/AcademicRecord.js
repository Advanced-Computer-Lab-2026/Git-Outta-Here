// Requirements: 54, 55 — academic history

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
    enum: ['COMPLETED', 'CURRENT', 'FAILED', 'UNATTENDED'],
    required: true
  },
  semester: {
    type: Number,
    min: 1
  },
  academicYear: {
    type: String, // e.g., "2024-2025" or "2024"
    required: true
  },
  termSeason: {
    type: String,
    enum: ['WINTER', 'SPRING', 'SUMMER', 'FIRST_MAKEUP', 'SECOND_MAKEUP'],
    required: true
  },
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicTerm'
  }
}, { timestamps: true });

// Ensure a student cannot have multiple records for the same course in the same status/semester
AcademicRecordSchema.index({ student: 1, course: 1, academicYear: 1, termSeason: 1 }, { unique: true });

module.exports = mongoose.model('AcademicRecord', AcademicRecordSchema);
