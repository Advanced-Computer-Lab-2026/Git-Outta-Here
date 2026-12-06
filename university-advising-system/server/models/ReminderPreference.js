// Requirements: 152 — email reminder preferences

const mongoose = require('mongoose');

// Minutes before a meeting. An empty list means no reminders; no document means the default (24 hours and 1 hour).
const ReminderPreferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    minutes: { type: [Number], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ReminderPreference', ReminderPreferenceSchema);
