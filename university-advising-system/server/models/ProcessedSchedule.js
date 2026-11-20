// Requirements: 49, 80, 81, 82 — processed student schedules

const mongoose = require('mongoose');

 // Created when a normal student is assigned to a schedule group.
// Slots are copied from the group's published template.
const SlotSchema = new mongoose.Schema({
  slotId:        String,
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

const ProcessedScheduleSchema = new mongoose.Schema({
  student:        { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  term:           { type: String, required: true },
  studyGroup:     String,
  slots:          [SlotSchema],
  scheduleStatus: { type: String, default: 'Processed' },
  status:         { type: String, default: 'ACTIVE' },
  // Reqs 80, 81, 82 — Track version of processed schedule matching audit activity log
  version:        { type: Number, default: 1 },
}, { timestamps: true });

ProcessedScheduleSchema.index({ student: 1, term: 1 }, { unique: true });

module.exports = mongoose.model('ProcessedSchedule', ProcessedScheduleSchema);