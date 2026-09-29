const mongoose = require('mongoose');

// Senior exit exam registration and completion record
const ExitExamRequestSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('ExitExamRequest', ExitExamRequestSchema);
