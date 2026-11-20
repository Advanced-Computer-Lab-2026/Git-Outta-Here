// Requirements: 89 — one-off data fix

const config = require('/config/env');
const mongoose = require('mongoose');
const WalletTransaction = require('../models/WalletTransaction');

async function fix() {
  try {
    await mongoose.connect(config.MONGO_URI);
    const result = await WalletTransaction.updateOne(
      { relatedRequest: 'Req-99: Repeat Course' },
      { $set: { relatedRequest: 'Repeat Course' } }
    );
    console.log('Fixed', result.modifiedCount, 'transaction(s)');
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
fix();
