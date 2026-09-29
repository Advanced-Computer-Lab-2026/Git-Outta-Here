const mongoose = require('mongoose');

// Student scheduling preferences, day-off preferences, preferred time slots
const SchedulingPreferenceSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('SchedulingPreference', SchedulingPreferenceSchema);
