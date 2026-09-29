const mongoose = require('mongoose');

// Course slot swap request between two students with advisor approval pipeline
const SwapRequestSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('SwapRequest', SwapRequestSchema);
