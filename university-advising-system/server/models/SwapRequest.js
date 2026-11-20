// Requirements: 35–39 — whole-schedule swap requests

const mongoose = require('mongoose');

const SwapRequestSchema = new mongoose.Schema({
  requester: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  requesterGroup: { type: String, required: true },
  desiredGroups: [{ type: String, required: true }],
  term: { type: String, required: true },
  status: { 
    type: String, 
    enum: ['Open', 'Completed', 'Withdrawn', 'Expired'], 
    default: 'Open' 
  }
}, { timestamps: true });

module.exports = mongoose.model('SwapRequest', SwapRequestSchema);