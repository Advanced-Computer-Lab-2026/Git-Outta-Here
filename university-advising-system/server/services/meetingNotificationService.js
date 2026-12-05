// Requirements: 150–154 — meeting notices (in-app and email)

const User = require('../models/User');
const notificationService = require('./notificationService');
const emailService = require('./emailService');

/**
 * Tells one participant: in-app always, plus an email unless `email` is false. A failed notice is logged and never
 * undoes the action that caused it.
 */
async function toUser(userId, payload, meeting, { email = true } = {}) {
  try {
    const user = await User.findById(userId).select('email fullName status').lean();
    if (!user || user.status !== 'ACTIVE') return;
    await notificationService.notify({ ...payload, userId, relatedEntity: { kind: 'Meeting', id: meeting._id } });
    if (!email) return;
    await emailService.execute({
      template: 'MEETING_NOTICE', email: user.email, name: user.fullName,
      extra: { subject: payload.title, message: payload.message },
    });
  } catch (err) {
    console.error('[meetings] Notice failed:', err.message);
  }
}

module.exports = { toUser };
