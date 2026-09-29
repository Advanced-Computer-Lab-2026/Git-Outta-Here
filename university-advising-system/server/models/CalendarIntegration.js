const mongoose = require('mongoose');

// Sync metadata for exporting schedules to Google Calendar / iCal / Outlook
const CalendarIntegrationSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('CalendarIntegration', CalendarIntegrationSchema);
