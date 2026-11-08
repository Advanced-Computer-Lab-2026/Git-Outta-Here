const mongoose = require('mongoose');

//if u think that u need more pls add cause i dont know what i am doing

const DeferredChargeSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true
  },
  request: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExtraHoursRequest', // Links back to the extra hours request
    required: true,
    unique: true // A request can only be deferred once
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['OUTSTANDING', 'PAID', 'CANCELLED'],
    default: 'OUTSTANDING',
    index: true
  },
  installmentReference: {
    type: String,
    default: 'NEXT_INSTALLMENT' // Or a specific ID if you have an Installment model
  },
  notes: {
    type: String,
    trim: true
  }
}, { timestamps: true });

module.exports = mongoose.model('DeferredCharge', DeferredChargeSchema);