const mongoose = require('mongoose');

// User schema with authentication, credentials, and role (student, advisor, coordinator, administrator)
const UserSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);
