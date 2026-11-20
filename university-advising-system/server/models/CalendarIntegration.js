// Requirements: 116 — calendar connection

const mongoose = require('mongoose');

const PROVIDERS = ['google', 'outlook'];
const STATUSES = ['CONNECTED', 'NEEDS_REAUTH', 'DISCONNECTED'];
const SYNC_STATUSES = ['NEVER', 'SUCCESS', 'FAILED'];

// A single event this account created in the external calendar. Stored so a
// re-sync can remove exactly the events it previously produced instead of
// duplicating them (Req. 116).
const SyncedEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true },
    courseCode: { type: String },
    componentType: { type: String },
    day: { type: String },
    startTime: { type: String },
    endTime: { type: String },
  },
  { _id: false }
);

/**
 * An OAuth link between a student account and a third-party calendar
 * (Req. 116). One integration per user per provider.
 *
 * Tokens are AES-256-GCM encrypted (utils/tokenCrypto.js) and excluded from
 * queries by default. No calendar password is ever requested or stored.
 */
const CalendarIntegrationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: PROVIDERS,
      default: 'google',
      required: true,
    },
    providerAccountEmail: { type: String, trim: true, lowercase: true },

    // Credentials - never returned to clients.
    accessToken: { type: String, select: false },
    refreshToken: { type: String, select: false },
    tokenExpiresAt: { type: Date },
    scopes: [{ type: String }],

    status: { type: String, enum: STATUSES, default: 'CONNECTED' },
    calendarId: { type: String, default: 'primary', trim: true },
    timezone: { type: String, default: 'Africa/Cairo', trim: true },

    lastSyncedAt: { type: Date },
    lastSyncStatus: { type: String, enum: SYNC_STATUSES, default: 'NEVER' },
    lastSyncError: { type: String, default: null },
    lastSyncEventCount: { type: Number, default: 0 },
    syncedEvents: { type: [SyncedEventSchema], default: [] },
  },
  { timestamps: true }
);

CalendarIntegrationSchema.index({ user: 1, provider: 1 }, { unique: true });

// Belt and braces: even an accidental res.json(integration) cannot leak tokens.
CalendarIntegrationSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.accessToken;
    delete ret.refreshToken;
    return ret;
  },
});

CalendarIntegrationSchema.statics.PROVIDERS = PROVIDERS;
CalendarIntegrationSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('CalendarIntegration', CalendarIntegrationSchema);
