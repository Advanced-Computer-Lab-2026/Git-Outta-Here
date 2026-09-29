const mongoose = require('mongoose');
//Req. 28, 29 — Standard Schedule Template schema
const SlotSchema = new mongoose.Schema({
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

ScheduleTemplateSchema.index(
  { major: 1, semester: 1, studyGroup: 1, term: 1 },
  { unique: true }
);

module.exports = mongoose.model('ScheduleTemplate', ScheduleTemplateSchema);