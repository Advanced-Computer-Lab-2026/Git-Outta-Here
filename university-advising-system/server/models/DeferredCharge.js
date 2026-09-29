const mongoose = require('mongoose');

// Postponed institutional fee charges and payment deadlines
const DeferredChargeSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('DeferredCharge', DeferredChargeSchema);
