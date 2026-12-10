// Requirements: 152, 190 — meeting and follow-up reminder preferences

const mongoose = require('mongoose');

// Minutes before a meeting and days before a follow-up's due date. An empty list means no reminders; a list never saved
// means the default (24 hours and 1 hour; 1 day, at 9:00).
const ReminderPreferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    minutes: { type: [Number], default: undefined },
    followUpDays: { type: [Number], default: undefined },
    followUpTime: { type: String, default: undefined }, // 'HH:mm', university time
  },
  { timestamps: true }
);

module.exports = mongoose.model('ReminderPreference', ReminderPreferenceSchema);
