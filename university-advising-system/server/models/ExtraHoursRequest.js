const mongoose = require('mongoose');

// Overload credit hour petition with coordinator approval status
const ExtraHoursRequestSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('ExtraHoursRequest', ExtraHoursRequestSchema);
