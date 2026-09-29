const mongoose = require('mongoose');

// Single student request to move to an alternative section or slot
const SlotChangeRequestSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('SlotChangeRequest', SlotChangeRequestSchema);
