const mongoose = require('mongoose');

// Student digital advising wallet balance for registration fees and adjustments
const WalletSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('Wallet', WalletSchema);
