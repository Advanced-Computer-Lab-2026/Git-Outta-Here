const mongoose = require('mongoose');

// System advising notifications, read status, and message payloads
const NotificationSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('Notification', NotificationSchema);
