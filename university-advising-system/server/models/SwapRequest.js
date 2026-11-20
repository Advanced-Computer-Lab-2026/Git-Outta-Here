// Requirements: 35–39 — whole-schedule swap requests

const mongoose = require('mongoose');
const { SWAP_STATUSES } = require('../constants/statuses');

const SwapRequestSchema = new mongoose.Schema({
  requester: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  requesterGroup: { type: String, required: true },
  desiredGroups: [{ type: String, required: true }],
  term: { type: String, required: true },
  status: { 
    type: String, 
    enum: SWAP_STATUSES, 
    default: 'Open' 
  }
}, { timestamps: true });

module.exports = mongoose.model('SwapRequest', SwapRequestSchema);