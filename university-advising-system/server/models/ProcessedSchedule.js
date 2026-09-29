const mongoose = require('mongoose');

// Persisted validated student term schedule
const ProcessedScheduleSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('ProcessedSchedule', ProcessedScheduleSchema);
