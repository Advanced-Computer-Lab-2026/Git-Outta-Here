const mongoose = require('mongoose');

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
    blockingStep: { type: String, default: 'None' },
    advisingReason:   { type: String },
    workflowStatus: { type: String, enum: ['SCHEDULE ASSIGNED', 'SWAP REQUEST OPEN', 'SWAP COMPLETED', 'SWAP WITHDRAWN', 'SWAP EXPIRED', 'NOT STARTED', 'DRAFT', 'READY FOR STUDENT REVIEW', 'CHANGE REQUEST PENDING', 'PENDING APPROVAL', 'AWAITING PAYMENT CHOICE', 'DEFERRED TO NEXT INSTALLMENT', 'READY TO PROCESS FINALIZED', 'PROCESSED', 'REOPENED'], default: 'NOT STARTED' }
  },

  { timestamps: true }
  
);

module.exports = mongoose.model('Student', StudentSchema);

/*

// Nicole's Implementation

  userId:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fullName:         { type: String, required: true },
  gucEmail:         { type: String, required: true, unique: true },
  role:             { type: String, required: true, default: 'student' },
  studentId:        { type: String, required: true, unique: true },
  faculty:          { type: String, required: true },
  major:            { type: String, required: true },
  studentType:      { type: String, required: true },
  GPA:              { type: Number, required: true },
  academicStanding: { type: String, required: true },
  studyGroup:       { type: String },
  enrollmentStatus: { type: String, required: true },
  enrollmentDate:   { type: Date, required: true },
  advisor:          { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor' },
  scheduleStatus:   { type: String, required: true },

  // Advising specific attributes (from Req 59)
  
  advisingReason:   { type: String }, // e.g., probation, transfer, etc.
  creditHourAllowance: { type: Number },
  bachelorProjectEligibility: { type: Boolean, default: false },

  // Account status (from Req 10)
  
  accountStatus:    { type: String, enum: ['ACTIVE', 'DEACTIVATED'], default: 'ACTIVE' },
}, { timestamps: true });

*/
