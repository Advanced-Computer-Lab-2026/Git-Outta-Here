// Requirements: 151, 152, 153 — reminder preferences and the timed meeting jobs

const Meeting = require('../models/Meeting');
const ReminderPreference = require('../models/ReminderPreference');
const User = require('../models/User');
const calendar = require('./meetingCalendarService');
const meetings = require('./meetingService');
const notices = require('./meetingNotificationService');
const templates = require('./notificationTemplates');
const rules = require('./meetingRules');

const MINUTE = 60 * 1000;
const MIN_MINUTES = 5;
const MAX_MINUTES = 7 * 24 * 60;
const MAX_REMINDERS = 5;
const INTERVAL_MS = MINUTE;

// Req. 152
async function getPreferences(userId) {
  await rules.loadActor(userId);
  return {
    minutes: [...(await calendar.reminderMinutes(userId))].sort((a, b) => b - a),
    limits: { min: MIN_MINUTES, max: MAX_MINUTES, count: MAX_REMINDERS },
  };
}

// Req. 152 — up to five times before a meeting; an empty list turns reminders off.
async function setPreferences(userId, body) {
  await rules.loadActor(userId);
  const { minutes } = body;
  if (!Array.isArray(minutes)) rules.fail(400, 'Send the reminder times as a list of minutes.');
  const unique = [...new Set(minutes)];
  if (unique.some((value) => !Number.isInteger(value) || value < MIN_MINUTES || value > MAX_MINUTES)) {
    rules.fail(400, 'A reminder is between 5 minutes and 7 days before the meeting.');
  }
  if (unique.length > MAX_REMINDERS) rules.fail(400, `Choose at most ${MAX_REMINDERS} reminders.`);
  await ReminderPreference.findOneAndUpdate({ user: userId }, { $set: { minutes: unique } }, { upsert: true });
  // Req. 153 — the connected calendar reminds at the same times.
  await calendar.syncUserMeetings(userId);
  return getPreferences(userId);
}

/**
 * Sends the reminders of one participant that are due. A reminder whose time had passed before the meeting time (or the
 * preference) was set is skipped. Each is claimed before sending, so it goes out at most once; when several are due at
 * the same moment (the server was off) only one message is sent.
 */
async function remind(meeting, userId, now) {
  const preference = await ReminderPreference.findOne({ user: userId }).lean();
  const minutes = preference ? preference.minutes : calendar.DEFAULT_REMINDERS;
  const since = Math.max(meeting.timeSetAt.getTime(), preference?.updatedAt?.getTime() || 0);
  const due = minutes.filter((value) => {
    const at = meeting.startsAt.getTime() - value * MINUTE;
    return at <= now.getTime() && at >= since
      && !meeting.reminders.some((sent) => String(sent.user) === String(userId) && sent.minutes === value);
  });
  if (!due.length) return false;
  const claimed = await Meeting.updateOne(
    { _id: meeting._id, status: 'Scheduled', startsAt: meeting.startsAt, reminders: { $not: { $elemMatch: { user: userId, minutes: Math.min(...due) } } } },
    { $push: { reminders: { $each: due.map((value) => ({ user: userId, minutes: value })) } } }
  );
  if (!claimed.modifiedCount) return false;
  const other = await User.findById(String(userId) === String(meeting.host) ? meeting.guest : meeting.host).select('fullName').lean();
  await notices.toUser(userId, templates.meetingReminder({
    name: other?.fullName || 'the other participant',
    when: rules.formatDateTime(meeting.startsAt),
    mode: rules.modeLabel(meeting.mode),
    where: calendar.whereText(meeting),
  }), meeting);
  return true;
}

// Req. 152
async function sendReminders(now = new Date()) {
  const upcoming = await Meeting.find({
    status: 'Scheduled', startsAt: { $gt: now, $lte: new Date(now.getTime() + MAX_MINUTES * MINUTE) },
  });
  let sent = 0;
  for (const meeting of upcoming) {
    for (const userId of [meeting.host, meeting.guest]) {
      // eslint-disable-next-line no-await-in-loop
      if (await remind(meeting, userId, now)) sent += 1;
    }
  }
  return sent;
}

/** One pass over everything about meetings that happens by time. Safe to run repeatedly. */
async function runMeetingJobs(now = new Date()) {
  await meetings.cancelInvalid(now);
  await meetings.closeLeftoverRequests(now);
  await calendar.retryPending(now);
  return { reminders: await sendReminders(now) };
}

let timer = null;
let kickoff = null;
let running = false;

function startScheduler(intervalMs = INTERVAL_MS) {
  if (timer || process.env.NODE_ENV === 'test') return;
  const run = async () => {
    // A slow pass (many emails) is not overlapped by the next tick.
    if (running) return;
    running = true;
    try {
      await runMeetingJobs();
    } catch (err) {
      console.error('[meetings] Scheduled run failed:', err.message);
    } finally {
      running = false;
    }
  };
  kickoff = setTimeout(run, 7000);
  timer = setInterval(run, intervalMs);
  kickoff.unref?.();
  timer.unref?.();
}

function stopScheduler() {
  clearTimeout(kickoff);
  clearInterval(timer);
  kickoff = null;
  timer = null;
}

module.exports = { getPreferences, setPreferences, sendReminders, runMeetingJobs, startScheduler, stopScheduler };
