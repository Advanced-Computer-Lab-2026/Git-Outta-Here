const mongoose = require('mongoose');

// Student domain profile, academic standing, major, minor, GPA, and assigned advisor
const StudentSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('Student', StudentSchema);
