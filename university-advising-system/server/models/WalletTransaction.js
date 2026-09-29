const mongoose = require('mongoose');

// Ledger transaction for wallet debits, credits, and refunds
const WalletTransactionSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('WalletTransaction', WalletTransactionSchema);
