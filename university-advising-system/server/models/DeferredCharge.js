const mongoose = require('mongoose');

// Outstanding deferred institutional fee charges linked to next university installment (Req. 90, 92)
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
    required: true,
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
  }
}, { timestamps: true });

module.exports = mongoose.model('DeferredCharge', DeferredChargeSchema);
