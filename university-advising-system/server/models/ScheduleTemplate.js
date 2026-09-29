const mongoose = require('mongoose');

// Cohort-based standard semester plan template
const ScheduleTemplateSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('ScheduleTemplate', ScheduleTemplateSchema);
