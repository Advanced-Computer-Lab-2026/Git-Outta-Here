const mongoose = require('mongoose');

// Payment records with payment gateway transaction IDs and receipt metadata
const PaymentSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('Payment', PaymentSchema);
