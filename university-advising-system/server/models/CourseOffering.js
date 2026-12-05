
// Requirements: 22–27 — course offerings
// Summer additions: Requirements 130, 132, 133

const mongoose = require('mongoose');

const PUBLICATION_STATUSES = ['draft', 'published', 'cancelled'];

const eligibleGroupSchema = new mongoose.Schema(
  {
    major: { type: String, required: true, trim: true, uppercase: true },
    semester: { type: Number, required: true, min: 1, max: 10 },
  },
  { _id: false }
);

const courseOfferingSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    term: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicTerm',
      required: true,
      index: true,
    },
    instructors: {
      type: [{ type: String, trim: true }],
      validate: [(v) => v.length > 0, 'At least one instructor is required.'],
    },
    eligibleGroups: {
      type: [eligibleGroupSchema],
      validate: [
        (v) => v.length > 0,
        'At least one eligible major/semester group is required.',
      ],
    },
    publicationStatus: {
      type: String,
      enum: PUBLICATION_STATUSES,
      default: 'draft',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // Req. 132 — a Summer offering is cancelled at finalization when fewer students than this paid.
    minEnrollment: {
      type: Number,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Minimum enrollment must be a whole number.',
      },
    },
  },
  { timestamps: true }
);

// A catalogue course is delivered at most once per academic term.
courseOfferingSchema.index({ course: 1, term: 1 }, { unique: true });

courseOfferingSchema.statics.PUBLICATION_STATUSES = PUBLICATION_STATUSES;

module.exports = mongoose.model('CourseOffering', courseOfferingSchema);
