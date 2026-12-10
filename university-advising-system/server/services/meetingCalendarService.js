// Requirements: 150, 151, 153 — meeting events in Google Calendar, Google Meet links and calendar files

const Meeting = require('../models/Meeting');
const User = require('../models/User');
const ReminderPreference = require('../models/ReminderPreference');
const calendarService = require('./calendarService');
const rules = require('./meetingRules');

const DEFAULT_REMINDERS = [1440, 60];
const MAX_ATTEMPTS = 5;

/** Req. 152 — minutes before a meeting at which this person wants to be reminded. */
async function reminderMinutes(userId) {
  const preference = await ReminderPreference.findOne({ user: userId }).lean();
  return preference?.minutes ?? DEFAULT_REMINDERS;
}

/** The sentence that says how to attend. */
function whereText(meeting) {
  if (meeting.mode === 'in_person') return `Location: ${meeting.location}.`;
  return meeting.meetLink ? `Google Meet: ${meeting.meetLink}` : 'The Google Meet link is still being created; it will appear on the meeting page.';
}

async function people(meeting) {
  const users = await User.find({ _id: { $in: [meeting.host, meeting.guest] } }).select('fullName email').lean();
  const find = (id) => users.find((user) => String(user._id) === String(id)) || {};
  return { host: find(meeting.host), guest: find(meeting.guest) };
}

const description = (meeting) => [
  `Reason: ${meeting.reason}`,
  whereText(meeting),
  'Created by the GUC University Advising System.',
].join('\n');

async function eventBody(meeting, userId, names) {
  const other = String(userId) === String(meeting.host) ? names.guest : names.host;
  const minutes = await reminderMinutes(userId);
  return {
    summary: `Meeting with ${other.fullName || 'the other participant'}`,
    description: description(meeting),
    location: meeting.mode === 'online' ? meeting.meetLink || undefined : meeting.location,
    start: { dateTime: meeting.startsAt.toISOString(), timeZone: rules.TIMEZONE },
    end: { dateTime: meeting.endsAt.toISOString(), timeZone: rules.TIMEZONE },
    // Req. 153 — the calendar reminds at the same times as the email preferences.
    reminders: { useDefault: false, overrides: minutes.map((value) => ({ method: 'popup', minutes: value })) },
  };
}

/** Creates, updates or removes one participant's event so it matches the meeting. */
async function syncParticipant(meeting, userId, names, connected) {
  const existing = meeting.calendarEvents.find((event) => String(event.user) === String(userId));
  if (meeting.status === 'Cancelled') {
    if (!existing) return;
    const calendar = await calendarService.openCalendar(userId);
    if (calendar) await calendarService.removeEvent(calendar, existing.eventId);
    meeting.calendarEvents = meeting.calendarEvents.filter((event) => String(event.user) !== String(userId));
    return;
  }
  const calendar = await calendarService.openCalendar(userId);
  if (!calendar) return;

  const isHost = String(userId) === String(meeting.host);
  const body = await eventBody(meeting, userId, names);
  if (isHost) {
    // The Meet link belongs to the host's event. A guest without a connected calendar is added so they can join.
    body.attendees = meeting.mode === 'online' && !connected.guest ? [{ email: names.guest.email }] : [];
    if (meeting.mode === 'online' && !meeting.meetLink) {
      body.conferenceData = {
        createRequest: { requestId: `meeting-${meeting._id}-${meeting.revision}`, conferenceSolutionKey: { type: 'hangoutsMeet' } },
      };
    } else if (meeting.mode === 'in_person') {
      body.conferenceData = null;
    }
  }

  const saved = await calendarService.saveEvent(calendar, existing?.eventId || null, body);
  if (existing) existing.eventId = saved.id;
  else meeting.calendarEvents.push({ user: userId, eventId: saved.id });

  if (isHost && meeting.mode === 'online' && !meeting.meetLink) {
    const link = saved.hangoutLink || saved.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri;
    if (link) meeting.meetLink = link;
  }
}

/**
 * Brings both calendars in line with the meeting. Never throws: a Google failure keeps the booking and is retried by
 * the scheduler. A link is only ever the one Google returned.
 */
async function syncMeeting(meetingId) {
  const meeting = await Meeting.findById(meetingId);
  if (!meeting) return null;
  let failed = false;
  try {
    if (meeting.mode === 'in_person') meeting.meetLink = null;
    const names = await people(meeting);
    const connected = {
      host: await calendarService.isConnected(meeting.host),
      guest: await calendarService.isConnected(meeting.guest),
    };
    // The host goes first, so the guest's event already carries the new link.
    for (const userId of [meeting.host, meeting.guest]) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await syncParticipant(meeting, userId, names, connected);
      } catch (err) {
        failed = true;
        console.error('[meetings] Calendar update failed:', err.message);
      }
    }
    const wantsLink = meeting.status === 'Scheduled' && meeting.mode === 'online';
    meeting.meetStatus = !wantsLink ? 'None' : meeting.meetLink ? 'Ready' : 'Pending';
    meeting.calendarPending = failed || (wantsLink && !meeting.meetLink);
    meeting.calendarAttempts = meeting.calendarPending ? meeting.calendarAttempts + 1 : 0;
    await meeting.save();
  } catch (err) {
    console.error('[meetings] Calendar update failed:', err.message);
  }
  return meeting;
}

/** Retries meetings whose calendar update or Meet link is still missing, a limited number of times. */
async function retryPending(now = new Date()) {
  const due = await Meeting.find({ calendarPending: true, calendarAttempts: { $lt: MAX_ATTEMPTS }, endsAt: { $gt: now } })
    .select('_id').lean();
  for (const { _id } of due) {
    // eslint-disable-next-line no-await-in-loop
    await syncMeeting(_id);
  }
}

const upcomingOf = (userId, now) => Meeting.find({
  status: 'Scheduled', endsAt: { $gt: now }, $or: [{ host: userId }, { guest: userId }],
}).select('_id').lean();

/** Req. 153 — puts the upcoming meetings of an account into its calendar (after connecting or new preferences). */
async function syncUserMeetings(userId, now = new Date()) {
  for (const { _id } of await upcomingOf(userId, now)) {
    // eslint-disable-next-line no-await-in-loop
    await Meeting.updateOne({ _id }, { calendarAttempts: 0 });
    // eslint-disable-next-line no-await-in-loop
    await syncMeeting(_id);
  }
}

/** Req. 153 — removes this account's meeting events before its calendar is disconnected. */
async function removeUserEvents(userId) {
  const meetings = await Meeting.find({ 'calendarEvents.user': userId });
  if (!meetings.length) return;
  let calendar = null;
  try {
    calendar = await calendarService.openCalendar(userId);
  } catch (err) {
    console.error('[meetings] Calendar events could not be removed:', err.message);
  }
  for (const meeting of meetings) {
    const event = meeting.calendarEvents.find((entry) => String(entry.user) === String(userId));
    // eslint-disable-next-line no-await-in-loop
    if (calendar) await calendarService.removeEvent(calendar, event.eventId);
    meeting.calendarEvents = meeting.calendarEvents.filter((entry) => String(entry.user) !== String(userId));
    // eslint-disable-next-line no-await-in-loop
    await meeting.save();
  }
}

/** Req. 153 — a calendar file for one meeting, with the participant's reminder times. Works with no Google account. */
async function buildIcs(meeting, userId) {
  const method = meeting.status === 'Cancelled' ? 'CANCEL' : 'PUBLISH';
  return {
    filename: `meeting-${meeting.startsAt.toISOString().slice(0, 10)}.ics`,
    ics: icsFile([await icsEvent(meeting, userId)], method),
  };
}

/** Req. 153 — one file with several meetings. */
async function buildIcsOfAll(meetings, userId) {
  const events = await Promise.all(meetings.map((meeting) => icsEvent(meeting, userId)));
  return { filename: 'upcoming-meetings.ics', ics: icsFile(events, 'PUBLISH') };
}

function icsFile(events, method) {
  return calendarService.buildIcsCalendar(events, { timezone: rules.TIMEZONE, calendarName: 'Advising meetings', method });
}

/** One meeting as a calendar file entry, with the participant's reminder times as alarms. */
async function icsEvent(meeting, userId) {
  const names = await people(meeting);
  const other = String(userId) === String(meeting.host) ? names.guest : names.host;
  const cancelled = meeting.status === 'Cancelled';
  return {
    uid: `meeting-${meeting._id}`,
    summary: `Meeting with ${other.fullName || 'the other participant'}`,
    description: description(meeting),
    location: meeting.mode === 'online' ? meeting.meetLink || 'Online' : meeting.location,
    url: meeting.mode === 'online' ? meeting.meetLink : null,
    startUtc: calendarService.formatIcsUtc(meeting.startsAt),
    endUtc: calendarService.formatIcsUtc(meeting.endsAt),
    sequence: meeting.revision,
    cancelled,
    alarmMinutes: cancelled ? [] : await reminderMinutes(userId),
  };
}

module.exports = {
  DEFAULT_REMINDERS, reminderMinutes, whereText, syncMeeting, retryPending, syncUserMeetings, removeUserEvents, buildIcs,
  buildIcsOfAll,
};
