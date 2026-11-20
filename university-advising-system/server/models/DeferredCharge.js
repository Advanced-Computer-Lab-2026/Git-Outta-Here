// Requirements: 90, 92, 97–102 — deferred extra-hours charges

const mongoose = require('mongoose');

// Outstanding deferred institutional fee charges linked to next university installment (Req. 90, 92)
//if u think that u need more pls add cause i dont know what i am doing

const DeferredChargeSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true
  },
  extraHoursRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExtraHoursRequest',
    required: true,
    index: true
  },
  request: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExtraHoursRequest', // Links back to the extra hours request
    unique: true // A request can only be deferred once
  },
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicTerm'
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    default: 'EGP'
  },
  installmentReference: {
    type: String,
    unique: true
  },
  status: {
    type: String,
    enum: ['OUTSTANDING', 'PAID', 'CANCELLED'],
    default: 'OUTSTANDING',
    index: true
  },
  confirmedAt: {
    type: Date,
    default: Date.now
  },
  notes: {
    type: String,
    trim: true
  }
}, { timestamps: true });

module.exports = mongoose.model('DeferredCharge', DeferredChargeSchema);
