const mongoose = require('mongoose');

const StudentSchema = new mongoose.Schema({

    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    studentId: { type: String, required: true, unique: true, trim: true },
    studentType: { type: String, required: true, enum: ['NORMAL', 'ADVISING'], default: 'NORMAL' },
    faculty: { type: String, required: true, default: 'MET' },
    major: { type: String, required: true, enum: ['CS', 'DMET'] },
    studyGroup: { type: String, trim: true },
    currentSemester: { type: Number, min: 1 }, 
    gpa: { type: Number, min: 0.7, max: 5.0 },
    academicStanding: { type: String, enum: ['PROBATION', 'GOOD_ACADEMIC_STANDING'] },
    enrollmentStatus: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', default: null },

  },

  { timestamps: true }
  
);

module.exports = mongoose.model('Student', StudentSchema);