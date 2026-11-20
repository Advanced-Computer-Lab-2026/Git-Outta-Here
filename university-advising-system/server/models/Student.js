// Requirements: 6–9, 50–53, 118, 121 — students

const mongoose = require('mongoose');

const NORMAL_WORKFLOW_STATUSES = [
  'Not Assigned',
  'Schedule Assigned',
  'Swap Request Open',
  'Swap Completed',
  'Swap Withdrawn',
  'Swap Expired'
];

const ADVISING_WORKFLOW_STATUSES = [
  'Not Started',
  'Not Opened',
  'Draft',
  'Ready for Student Review',
  'Change Request Pending',
  'Pending Approval',
  'Awaiting Payment Choice',
  'Deferred to Next Installment',
  'Ready to Process',
  'Processed',
  'Reopened'
];

const ALL_WORKFLOW_STATUSES = [
  ...NORMAL_WORKFLOW_STATUSES,
  ...ADVISING_WORKFLOW_STATUSES
];

const StudentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  studentId: { type: String, required: true, unique: true, trim: true },
  studentType: { type: String, required: true, enum: ['NORMAL', 'ADVISING'], default: 'NORMAL' },
  faculty: { type: String, required: true, default: 'MET' },
  major: { type: String, required: true, enum: ['CS', 'DMET'] },
  currentSemester: { type: Number, enum: [1, 3, 5, 7, 9], min: 1 },
  studyGroup: { type: Number, min: 1 },
  gpa: { type: Number, min: 0.7, max: 5.0 },
  academicStanding: { type: String, enum: ['PROBATION', 'GOOD_ACADEMIC_STANDING'] },
  enrollmentStatus: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', default: null },
  currentAdvisorAssignedAt: { type: Date },
  advisorHistory: [{
    advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor' },
    assignedAt: { type: Date, default: Date.now },
    removedAt: { type: Date }
  }],
  advisingReason: { type: String },
  workflowStatus: {
    type: String,
    enum: ALL_WORKFLOW_STATUSES,
    default: function () {
      return this.studentType === 'NORMAL' ? 'Not Assigned' : 'Not Started';
    }
  },
  blockingStep: {
    type: String,
    default: function () {
      return this.studentType === 'NORMAL' ? 'None' : 'Draft not created by advisor';
    }
  },
  statusUpdatedAt: {
    type: Date,
    default: Date.now
  },
  approvedExtraHours: {
    type: Number,
    default: 0
  },

  /**
   * Req. 118 — per-term academic standing ledger.
   *
   * `academicStanding` above is the student's *current* standing. To detect
   * "two consecutive semesters on probation" we also need to know the standing
   * recorded at the end of each past term.
   *
   * `termOrdinal` is a calendar ordinal (`year * 3 + seasonIndex` with
   * Spring=0, Summer=1, Winter=2) so two consecutive terms always differ by 1.
   * One entry per term — re-evaluating a term upserts, never duplicates.
   */
  academicStandingHistory: [{
    term: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', default: null },
    termName: { type: String, trim: true },
    termOrdinal: { type: Number },
    standing: { type: String, enum: ['PROBATION', 'GOOD_ACADEMIC_STANDING'] },
    gpa: { type: Number },
    recordedAt: { type: Date, default: Date.now }
  }],

  /**
   * Req. 118 — per-channel delivery pointer for the probation warning.
   *
   * The warning fires for the 2nd consecutive probation term
   * AND for every consecutive probation term after that, until the student
   * returns to good standing. Each channel advances its own pointer only after
   * that channel succeeds, so a partial failure (email ok, bell down) retries
   * just the failed channel on the next run without re-emailing.
   *
   * `streakStartOrdinal` is informational — the ordinal of the first probation
   * term in the streak the most recent warning belonged to.
   */
  probationWarning: {
    email: {
      lastTermOrdinal: { type: Number, default: null },
      lastSentAt: { type: Date, default: null },
      lastTerm: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', default: null },
      lastTermName: { type: String, default: null },
    },
    notification: {
      lastTermOrdinal: { type: Number, default: null },
      lastSentAt: { type: Date, default: null },
    },
    streakStartOrdinal: { type: Number, default: null },
  },

  /**
   * Req. 121 — per-term advising-deadline reminder delivery pointers.
   *
   * Mirrors the Req. 118 `probationWarning` pointers, but for the advisor/coordinator
   * reminder that fires before an assigned advising schedule's term advising
   * deadline while the schedule is still open. Each channel advances its own
   * pointer only after that channel succeeds, so an email outage (or a missing
   * advisor email) cannot suppress the in-app reminder.
   *
   * `lastTerm` stores the term name the pointer belongs to, so re-running the
   * same term never re-sends and the next open term fires again.
   */
  advisingReminder: {
    email: {
      lastTerm: { type: String, default: null },
      lastSentAt: { type: Date, default: null },
    },
    notification: {
      lastTerm: { type: String, default: null },
      lastSentAt: { type: Date, default: null },
    },
  },
}, { timestamps: true });

StudentSchema.pre('save', function (next) {
  if (this.isModified('workflowStatus') || this.isModified('blockingStep')) {
    this.statusUpdatedAt = new Date();
  }
  next();
});

const Student = mongoose.model('Student', StudentSchema);
Student.NORMAL_WORKFLOW_STATUSES = NORMAL_WORKFLOW_STATUSES;
Student.ADVISING_WORKFLOW_STATUSES = ADVISING_WORKFLOW_STATUSES;
Student.ALL_WORKFLOW_STATUSES = ALL_WORKFLOW_STATUSES;

module.exports = Student;