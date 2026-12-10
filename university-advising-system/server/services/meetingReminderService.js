// Requirements: 151, 152, 153, 190 — reminder preferences and the timed meeting jobs

const Meeting = require('../models/Meeting');
const ReminderPreference = require('../models/ReminderPreference');
const Student = require('../models/Student');
const User = require('../models/User');
const calendar = require('./meetingCalendarService');
const { localToUtc } = require('./calendarService');
const meetings = require('./meetingService');
const notices = require('./meetingNotificationService');
const templates = require('./notificationTemplates');
const rules = require('./meetingRules');

const MINUTE = 60 * 1000;
const MIN_MINUTES = 5;
const MAX_MINUTES = 7 * 24 * 60;
const MAX_REMINDERS = 5;
const INTERVAL_MS = MINUTE;
const MAX_FOLLOW_UP_DAYS = 30;
const DEFAULT_FOLLOW_UP_DAYS = [1];
// A due date has no time, so each person chooses when in the day its reminders go out.
const DEFAULT_FOLLOW_UP_TIME = '09:00';

// Reqs. 152, 190
async function getPreferences(userId) {
  await rules.loadActor(userId);
  const preference = await ReminderPreference.findOne({ user: userId }).lean();
  return {
    minutes: [...(await calendar.reminderMinutes(userId))].sort((a, b) => b - a),
    limits: { min: MIN_MINUTES, max: MAX_MINUTES, count: MAX_REMINDERS },
    followUpDays: [...(preference?.followUpDays ?? DEFAULT_FOLLOW_UP_DAYS)].sort((a, b) => b - a),
    followUpLimits: { min: 1, max: MAX_FOLLOW_UP_DAYS, count: MAX_REMINDERS },
    followUpTime: preference?.followUpTime ?? DEFAULT_FOLLOW_UP_TIME,
  };
}

function readTimes(value, { min, max, shape, range }) {
  if (!Array.isArray(value)) rules.fail(400, shape);
  const unique = [...new Set(value)];
  if (unique.some((item) => !Number.isInteger(item) || item < min || item > max)) rules.fail(400, range);
  if (unique.length > MAX_REMINDERS) rules.fail(400, `Choose at most ${MAX_REMINDERS} reminders.`);
  return unique;
}

// Reqs. 152, 190 — up to five times of each kind; an empty list turns that kind off, anything left out stays as it was.
async function setPreferences(userId, body) {
  await rules.loadActor(userId);
  const { minutes, followUpDays, followUpTime } = body;
  const change = {};
  if (minutes !== undefined || (followUpDays === undefined && followUpTime === undefined)) {
    change.minutes = readTimes(minutes, {
      min: MIN_MINUTES, max: MAX_MINUTES,
      shape: 'Send the reminder times as a list of minutes.', range: 'A reminder is between 5 minutes and 7 days before the meeting.',
    });
  }
  if (followUpDays !== undefined) {
    change.followUpDays = readTimes(followUpDays, {
      min: 1, max: MAX_FOLLOW_UP_DAYS,
      shape: 'Send the follow-up reminders as a list of days.', range: 'A follow-up reminder is between 1 and 30 days before the due date.',
    });
  }
  if (followUpTime !== undefined) {
    if (typeof followUpTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(followUpTime)) {
      rules.fail(400, 'The follow-up reminder time must be a time of day (HH:mm).');
    }
    change.followUpTime = followUpTime;
  }
  await ReminderPreference.findOneAndUpdate({ user: userId }, { $set: change }, { upsert: true });
  // Req. 153 — the connected calendar reminds at the same times.
  if (change.minutes) await calendar.syncUserMeetings(userId);
  return getPreferences(userId);
}

/**
 * Sends the reminders of one participant that are due. A reminder whose time had passed before the meeting time (or the
 * preference) was set is skipped. Each is claimed before sending, so it goes out at most once; when several are due at
 * the same moment (the server was off) only one message is sent.
 */
async function remind(meeting, userId, now) {
  const preference = await ReminderPreference.findOne({ user: userId }).lean();
  const minutes = preference?.minutes ?? calendar.DEFAULT_REMINDERS;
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

const dayOf = (iso) => new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
}).format(new Date(`${iso}T12:00:00Z`));

/**
 * Req. 190 — one follow-up action: whoever has to act is reminded, the person it was assigned to while it is Open or
 * Needs Meeting, the reviewer while it is Under Review. As with meetings, a reminder whose time passed before that (or
 * before the preference was set) is skipped, and several due at once are one message.
 */
async function remindFollowUp(meeting, followUp, now) {
  const reviewing = followUp.status === 'Under Review';
  const student = meeting.student ? await Student.findById(meeting.student).select('advisor').lean() : null;
  const reviewer = await meetings.reviewerOf(meeting, student);
  const userId = reviewing ? reviewer : meeting.guest;
  if (!userId) return false;

  const preference = await ReminderPreference.findOne({ user: userId }).lean();
  const [year, month, day] = followUp.dueDate.split('-').map(Number);
  const entered = { 'Under Review': followUp.submittedAt, 'Needs Meeting': followUp.reviewedAt }[followUp.status]
    || followUp._id.getTimestamp();
  const since = Math.max(entered.getTime(), preference?.updatedAt?.getTime() || 0);
  const [hour, minute] = (preference?.followUpTime ?? DEFAULT_FOLLOW_UP_TIME).split(':').map(Number);
  const due = (preference?.followUpDays ?? DEFAULT_FOLLOW_UP_DAYS).filter((days) => {
    const at = localToUtc(rules.TIMEZONE, year, month - 1, day - days, hour, minute).getTime();
    return at <= now.getTime() && at >= since && !(followUp.reminders || []).some(
      (sent) => String(sent.user) === String(userId) && sent.days === days && sent.dueDate === followUp.dueDate
    );
  });
  if (!due.length) return false;
  const claimed = await Meeting.updateOne(
    {
      _id: meeting._id,
      followUps: {
        $elemMatch: {
          _id: followUp._id, status: followUp.status,
          reminders: { $not: { $elemMatch: { user: userId, days: Math.min(...due), dueDate: followUp.dueDate } } },
        },
      },
    },
    { $push: { 'followUps.$.reminders': { $each: due.map((days) => ({ user: userId, days, dueDate: followUp.dueDate })) } } }
  );
  if (!claimed.modifiedCount) return false;
  const other = await User.findById(reviewing ? meeting.guest : reviewer).select('fullName').lean();
  await notices.toUser(userId, templates.followUpReminder({
    name: other?.fullName || 'the other participant', text: followUp.text, due: dayOf(followUp.dueDate), status: followUp.status,
  }), meeting);
  return true;
}

// Req. 190
async function sendFollowUpReminders(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: rules.TIMEZONE }).format(now);
  const waiting = ['Open', 'Under Review', 'Needs Meeting'];
  const found = await Meeting.find({ followUps: { $elemMatch: { status: { $in: waiting }, dueDate: { $gte: today } } } });
  let sent = 0;
  for (const meeting of found) {
    for (const followUp of meeting.followUps.filter((f) => waiting.includes(f.status) && f.dueDate >= today)) {
      // eslint-disable-next-line no-await-in-loop
      if (await remindFollowUp(meeting, followUp, now)) sent += 1;
    }
  }
  return sent;
}

/** One pass over everything about meetings that happens by time. Safe to run repeatedly. */
async function runMeetingJobs(now = new Date()) {
  await meetings.cancelInvalid(now);
  await meetings.closeLeftoverRequests(now);
  await calendar.retryPending(now);
  return { reminders: await sendReminders(now), followUpReminders: await sendFollowUpReminders(now) };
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
