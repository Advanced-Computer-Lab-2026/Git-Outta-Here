// Requirements: 149–151 — published office hour times

const mongoose = require('mongoose');
const { OFFICE_SLOT_STATUSES, MEETING_MODES } = require('../constants/statuses');

// One bookable time of an advisor or coordinator. One time takes one meeting.
const OfficeHourSlotSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hostRole: { type: String, enum: ['ADVISOR', 'COORDINATOR'], required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    modes: { type: [{ type: String, enum: MEETING_MODES }], required: true },
    location: { type: String, trim: true, default: '' },
    // Shared by the times created together by a weekly repeat.
    seriesId: { type: String, default: null },
    status: { type: String, enum: OFFICE_SLOT_STATUSES, default: 'Open' },
    // The meeting that booked the time, or whose pending reschedule request holds it.
    meeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', default: null },
  },
  { timestamps: true }
);

OfficeHourSlotSchema.index({ host: 1, startsAt: 1 });
OfficeHourSlotSchema.index({ status: 1, startsAt: 1 });

module.exports = mongoose.model('OfficeHourSlot', OfficeHourSlotSchema);
