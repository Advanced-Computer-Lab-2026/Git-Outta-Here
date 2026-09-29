const mongoose = require('mongoose');

// Master course definition, course code, title, credits, department, and prerequisites
const CourseSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('Course', CourseSchema);
