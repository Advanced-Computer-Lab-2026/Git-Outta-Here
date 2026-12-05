const mongoose = require('mongoose');

const VotingRoundSchema = new mongoose.Schema({
  term: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  candidateCourses: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true,
  }],
  minVotes: { type: Number, default: 10, min: 1 },
  
  // MOVED TO ROOT LEVEL HERE:
  status: {
    type: String,
    enum: ['Open', 'Closed'],
    default: 'Open',
    required: true,
  },

  votes: [
    {
      student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
      votedCourses: [
        { type: mongoose.Schema.Types.ObjectId, ref: 'Course' }
      ],
      votedAt: { type: Date, default: Date.now },
    }
  ],
  reminderSentAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('VotingRound', VotingRoundSchema);