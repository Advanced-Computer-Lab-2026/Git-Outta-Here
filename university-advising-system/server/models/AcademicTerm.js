const mongoose = require('mongoose');

// Academic terms, semester codes, registration windows, and active state
const AcademicTermSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('AcademicTerm', AcademicTermSchema);
