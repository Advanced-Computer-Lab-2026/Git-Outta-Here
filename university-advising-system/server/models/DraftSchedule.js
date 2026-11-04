
const mongoose = require('mongoose');

// Mirroring the SlotSchema from ProcessedSchedule for consistency
const SlotSchema = new mongoose.Schema({
  courseCode:    String,
  courseName:    String,
  componentType: { type: String, enum: ['lecture','tutorial','lab','bachelor project'] },
  groupNumber:   String,
  day:           String,
  startTime:     String,
  endTime:       String,
  room:          String,
  instructor:    String,
}, { _id: false });

const DraftScheduleSchema = new mongoose.Schema({
  student:        { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  term:           { type: String, required: true },
  slots:          [SlotSchema],
  status:         { type: String, default: 'ACTIVE' }, // e.g., ACTIVE, FINALIZED
}, { timestamps: true });

// Ensure a student has only one active draft per term
DraftScheduleSchema.index({ student: 1, term: 1 }, { unique: true });

module.exports = mongoose.model('DraftSchedule', DraftScheduleSchema);
