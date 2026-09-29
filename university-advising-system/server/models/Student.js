const mongoose = require('mongoose');

const StudentSchema = new mongoose.Schema({
  //what salma said and profile req 4
  userId:            { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fullName:          { type: String, required: true },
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
  currentSemester:  { type: Number, required: true },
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

module.exports = mongoose.model('Student', StudentSchema);
