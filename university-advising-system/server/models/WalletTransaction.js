// Requirements: 89, 91 — wallet transactions

const mongoose = require('mongoose');

// Ledger transaction for wallet debits, credits, and refunds
const WalletTransactionSchema = new mongoose.Schema({
  wallet: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', required: true },
  amount: { type: Number, required: true },
  type: { type: String, enum: ['payment', 'debit', 'refund'], required: true },
  relatedRequest: { type: mongoose.Schema.Types.Mixed },
  resultingBalance: { type: Number, required: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('WalletTransaction', WalletTransactionSchema);
