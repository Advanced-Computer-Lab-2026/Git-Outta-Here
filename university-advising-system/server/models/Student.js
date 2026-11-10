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
  }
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
