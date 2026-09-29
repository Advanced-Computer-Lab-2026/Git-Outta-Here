const mongoose = require('mongoose');

// Specific meeting slot, day of week, start time, end time, and room allocation
const CourseSlotSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('CourseSlot', CourseSlotSchema);
