const mongoose = require('mongoose');

// Petition to drop or replace a mandatory curriculum requirement
const MandatoryCourseRemovalRequestSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('MandatoryCourseRemovalRequest', MandatoryCourseRemovalRequestSchema);
