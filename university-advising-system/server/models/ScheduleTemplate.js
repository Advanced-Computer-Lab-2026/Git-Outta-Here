// Requirements: 28, 29, 30 — standard schedule templates

const mongoose = require('mongoose');
//Req. 28, 29 — Standard Schedule Template schema
 // Stores the major, semester, study group, term, and list of course slots.
const SlotSchema = new mongoose.Schema({
  slotId:        String,
  courseCode:    String,
  componentType: { type: String, enum: ['lecture','tutorial','lab'] },
  groupNumber:   String,
  day:           String,
  startTime:     String,
  endTime:       String,
  room:          String,
}, { _id: false });

const ScheduleTemplateSchema = new mongoose.Schema({
  major:      { type: String, enum: ['CS','DMET'], required: true },
  semester:   { type: Number, required: true },
  studyGroup: { type: String, required: true },
  term:       { type: String, required: true },
  slots:      [SlotSchema],
  status:     { type: String, default: 'ACTIVE' },
}, { timestamps: true });

//prevent 2 templates for same major/semester/group/term
ScheduleTemplateSchema.index(
  { major: 1, semester: 1, studyGroup: 1, term: 1 },
  { unique: true }
);

module.exports = mongoose.model('ScheduleTemplate', ScheduleTemplateSchema);