const mongoose = require('mongoose');

const SlotChangeRequestSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  courseCode: { type: String, required: true },
  componentType: { type: String, enum: ['lecture', 'tutorial', 'lab'], required: true },
  currentGroup: { type: String, required: true },
  preferenceNote: { type: String },
  status: { 
    type: String, 
    enum: ['Pending', 'Approved', 'Rejected', 'Withdrawn'], 
    default: 'Pending' 
  },
  advisorResponse: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('SlotChangeRequest', SlotChangeRequestSchema);