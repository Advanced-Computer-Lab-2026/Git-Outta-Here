// const mongoose = require('mongoose');

// // Approved graduation roadmap mapping remaining required semesters and credits
// const GraduationPlanSchema = new mongoose.Schema({
//   name: { type: String, trim: true },
//   status: { type: String, default: 'ACTIVE' },
//   metadata: { type: mongoose.Schema.Types.Mixed },
// }, { timestamps: true });

// module.exports = mongoose.model('GraduationPlan', GraduationPlanSchema);
const mongoose = require('mongoose');

const PlannedCourseSchema = new mongoose.Schema({
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  courseCode: { type: String, required: true },
  creditHours: { type: Number, required: true },
  isExitExam: { type: Boolean, default: false } // For approved exit-exam replacement
}, { _id: false });

const PlannedTermSchema = new mongoose.Schema({
  termName: { type: String, required: true }, // e.g., "Winter 2026", "Spring 2027"
  termSeason: { type: String, enum: ['WINTER', 'SPRING', 'SUMMER'], required: true },
  academicYear: { type: String, required: true },
  courses: [PlannedCourseSchema],
  totalCredits: { type: Number, default: 0 }
}, { _id: false });

const GraduationPlanSchema = new mongoose.Schema({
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
  status: {
    type: String,
    enum: ['DRAFT', 'SUBMITTED', 'ACCEPTED', 'REJECTED'],
    default: 'DRAFT',
    index: true
  },
  plannedTerms: [PlannedTermSchema],
  totalRemainingCredits: { type: Number, required: true },
  coordinatorResponse: { type: String, trim: true },
  submittedAt: { type: Date }
}, { timestamps: true });

// Ensure one active/draft plan per student per advisor or general uniqueness if needed
GraduationPlanSchema.index({ student: 1, status: 1 });

module.exports = mongoose.model('GraduationPlan', GraduationPlanSchema);