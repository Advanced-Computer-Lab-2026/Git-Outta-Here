const mongoose = require('mongoose');

// Advisor profile, department, office hours, and advisee list capacity
const AdvisorSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('Advisor', AdvisorSchema);
