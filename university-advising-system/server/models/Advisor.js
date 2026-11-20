// Requirements: 11, 12 — advisors

const mongoose = require('mongoose');

const AdvisorSchema = new mongoose.Schema({

    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

    status: { type: String, enum: ['ACTIVE', 'REMOVED'], default: 'ACTIVE' },

    // Suggested By AI But I Don't Think We Need It For Now, But We Can Keep It In Case We Want To Add It Later - Salma

    /*

    department: { type: String, trim: true },
    office: { type: String, trim: true },

    officeHours: [
      {
        day: { type: String, enum: ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'] }, 
        startTime: { type: String },
        endTime: { type: String },
      },
    ],

    adviseeCapacity: { type: Number, min: 0 },

    */
   
  },

  { timestamps: true }

);

module.exports = mongoose.model('Advisor', AdvisorSchema);