const mongoose = require('mongoose');

// Course offerings per academic term, section numbers, instructor, and capacity
const CourseOfferingSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('CourseOffering', CourseOfferingSchema);
