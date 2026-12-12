// Requirements: 149, 150 — publishing office hour times and listing the bookable ones

const crypto = require('crypto');
const OfficeHourSlot = require('../models/OfficeHourSlot');
const Meeting = require('../models/Meeting');
const User = require('../models/User');
const calendarService = require('./calendarService');
const rules = require('./meetingRules');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MAX_MINUTES = 60;
const MAX_WEEKS = 26;
const DAY = 24 * 60 * 60 * 1000;
const MODE_CHOICES = { online: ['online'], in_person: ['in_person'], both: ['online', 'in_person'] };

function parseDate(value, label) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!DATE.test(String(value)) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    rules.fail(400, `${label} must be a date (YYYY-MM-DD).`);
  }
  return date;
}

/** Validates the publish / edit form and returns the times it describes. Times are entered in university time. */
function readForm(body, now) {
  const first = parseDate(body.date, 'Date');
  const start = TIME.exec(String(body.startTime || ''));
  const end = TIME.exec(String(body.endTime || ''));
  if (!start || !end) rules.fail(400, 'Start and end time are required (HH:MM).');
  const minutes = (Number(end[1]) * 60 + Number(end[2])) - (Number(start[1]) * 60 + Number(start[2]));
  if (minutes <= 0) rules.fail(400, 'The end time must be after the start time.');
  if (minutes > MAX_MINUTES) rules.fail(400, 'A meeting can last 1 hour at most.');

  const modes = MODE_CHOICES[body.mode];
  if (!modes) rules.fail(400, 'Choose online, in person or both.');
  const location = modes.includes('in_person')
    ? rules.cleanText(body.location, 120, 'An office location for in-person times', { required: true })
    : '';
  if (first.getUTCDay() === 5) rules.fail(400, 'Office hours cannot be published on a Friday.');

  const last = body.repeatUntil ? parseDate(body.repeatUntil, 'Repeat until') : first;
  if (last < first) rules.fail(400, 'The repeat end date cannot be before the first date.');
  if (last - first > MAX_WEEKS * 7 * DAY) rules.fail(400, `A weekly repeat can cover ${MAX_WEEKS} weeks at most.`);

  const times = [];
  for (let day = first.getTime(); day <= last.getTime(); day += 7 * DAY) {
    const date = new Date(day);
    const at = (match) => calendarService.localToUtc(
      rules.TIMEZONE, date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), Number(match[1]), Number(match[2])
    );
    times.push({ startsAt: at(start), endsAt: at(end) });
  }
  if (times[0].startsAt <= now) rules.fail(400, 'The time must be in the future.');
  return { modes, location, times };
}

// The booking creates the Meet link in the host's calendar, so online times need that calendar.
async function assertOnlineAllowed(userId, modes) {
  if (modes.includes('online') && !(await calendarService.isConnected(userId))) {
    rules.fail(409, 'Connect your Google Calendar (Calendar Sync page) before offering online meetings.');
  }
}

async function assertFree(userId, times, exceptSlotId = null) {
  for (const { startsAt, endsAt } of times) {
    // eslint-disable-next-line no-await-in-loop
    const clash = await OfficeHourSlot.findOne({
      host: userId,
      status: { $ne: 'Withdrawn' },
      startsAt: { $lt: endsAt },
      endsAt: { $gt: startsAt },
      ...(exceptSlotId && { _id: { $ne: exceptSlotId } }),
    }).lean();
    if (clash) rules.fail(409, `This overlaps your time of ${rules.formatDateTime(clash.startsAt)}.`);
  }
}

const slotView = (slot, extra = {}) => ({
  id: String(slot._id),
  startsAt: slot.startsAt,
  endsAt: slot.endsAt,
  modes: [...slot.modes],
  location: slot.location,
  status: slot.status,
  repeats: Boolean(slot.seriesId),
  ...extra,
});

async function requireHost(userId) {
  const actor = await rules.loadActor(userId);
  if (!rules.HOST_ROLES.includes(actor.role)) rules.fail(403, 'Only advisors and coordinators publish office hours.');
  return actor;
}

// Req. 149 — my upcoming published times, and whether I may offer online meetings.
async function listMine(userId, now = new Date()) {
  const actor = await requireHost(userId);
  const slots = await OfficeHourSlot.find({ host: actor.id, status: { $ne: 'Withdrawn' }, endsAt: { $gt: now } })
    .sort({ startsAt: 1 }).lean();
  const meetings = await Meeting.find({ _id: { $in: slots.map((s) => s.meeting).filter(Boolean) } })
    .populate('guest', 'fullName').lean();
  const byId = new Map(meetings.map((m) => [String(m._id), m]));
  return {
    calendarConnected: await calendarService.isConnected(actor.id),
    timezone: rules.TIMEZONE,
    slots: slots.map((slot) => {
      const meeting = byId.get(String(slot.meeting));
      return slotView(slot, { meetingId: meeting ? String(meeting._id) : null, bookedBy: meeting?.guest?.fullName || null });
    }),
  };
}

// Req. 149
async function publish(userId, body, now = new Date()) {
  const actor = await requireHost(userId);
  const { modes, location, times } = readForm(body, now);
  await assertOnlineAllowed(actor.id, modes);
  await assertFree(actor.id, times);
  const seriesId = times.length > 1 ? crypto.randomUUID() : null;
  const slots = await OfficeHourSlot.insertMany(
    times.map((time) => ({ ...time, host: actor.id, hostRole: actor.role, modes, location, seriesId }))
  );
  return slots.map((slot) => slotView(slot));
}

async function ownOpenSlot(actor, slotId, now) {
  const slot = await OfficeHourSlot.findOne({ _id: rules.requireId(slotId, 'Office hour time'), host: actor.id }).lean();
  if (!slot || slot.status === 'Withdrawn') rules.fail(404, 'Office hour time not found.');
  if (slot.status !== 'Open') rules.fail(409, 'This time is booked or held. Reschedule or cancel the meeting instead.');
  if (slot.startsAt <= now) rules.fail(409, 'This time has already started.');
  return slot;
}

// Req. 149 — an unbooked time can be changed; one time only, never a whole repeat.
async function update(userId, slotId, body, now = new Date()) {
  const actor = await requireHost(userId);
  const slot = await ownOpenSlot(actor, slotId, now);
  const { modes, location, times } = readForm({ ...body, repeatUntil: null }, now);
  await assertOnlineAllowed(actor.id, modes);
  await assertFree(actor.id, times, slot._id);
  const updated = await OfficeHourSlot.findOneAndUpdate(
    { _id: slot._id, status: 'Open' }, { $set: { ...times[0], modes, location } }, { new: true }
  );
  if (!updated) rules.fail(409, 'This time was just booked.');
  return slotView(updated);
}

// Req. 149
async function withdraw(userId, slotId, now = new Date()) {
  const actor = await requireHost(userId);
  const slot = await ownOpenSlot(actor, slotId, now);
  const result = await OfficeHourSlot.updateOne({ _id: slot._id, status: 'Open' }, { $set: { status: 'Withdrawn' } });
  if (!result.modifiedCount) rules.fail(409, 'This time was just booked.');
  return { id: String(slot._id), status: 'Withdrawn' };
}

/** Leaves out the times that overlap a scheduled meeting of the host or of one of the people booking: booking refuses them. */
async function withoutBusy(slots, peopleIds, exceptMeetingId, now) {
  const ids = [...slots.map((slot) => slot.host), ...peopleIds].filter(Boolean);
  const meetings = await Meeting.find({
    status: 'Scheduled',
    endsAt: { $gt: now },
    $or: [{ host: { $in: ids } }, { guest: { $in: ids } }],
    ...(exceptMeetingId && { _id: { $ne: exceptMeetingId } }),
  }).select('host guest startsAt endsAt').lean();
  return slots.filter((slot) => {
    const needed = [slot.host, ...peopleIds].map(String);
    return !meetings.some((meeting) => meeting.startsAt < slot.endsAt && meeting.endsAt > slot.startsAt
      && (needed.includes(String(meeting.host)) || needed.includes(String(meeting.guest))));
  });
}

/**
 * Reqs. 150, 151 — open future times of the given hosts that can be booked, with the modes that can be chosen right now:
 * online is only offered while the host's Google Calendar is connected, because the booking creates the Meet link there.
 * `peopleIds` are those the meeting is for, whose own meetings also rule a time out; `exceptMeetingId` is the meeting
 * being moved, which does not count.
 */
async function openSlots(hostIds, now = new Date(), { peopleIds = [], exceptMeetingId = null } = {}) {
  const open = await OfficeHourSlot.find({ host: { $in: hostIds }, status: 'Open', startsAt: { $gt: now } })
    .sort({ startsAt: 1 }).lean();
  const slots = open.length ? await withoutBusy(open, peopleIds, exceptMeetingId, now) : [];
  if (!slots.length) return [];
  const users = await User.find({ _id: { $in: hostIds } }).select('fullName role').lean();
  const hosts = new Map();
  for (const user of users) {
    // eslint-disable-next-line no-await-in-loop
    hosts.set(String(user._id), { name: user.fullName, role: user.role, online: await calendarService.isConnected(user._id) });
  }
  return slots.map((slot) => {
    const host = hosts.get(String(slot.host));
    const modes = slot.modes.filter((mode) => mode !== 'online' || host?.online);
    return slotView(slot, { modes, host: { id: String(slot.host), name: host?.name || '—', role: host?.role } });
  }).filter((slot) => slot.modes.length);
}

// Req. 150 — the times I may book.
async function listAvailable(userId, now = new Date()) {
  const actor = await rules.loadActor(userId);
  if (actor.role === 'COORDINATOR') rules.fail(403, 'Coordinators do not book meetings.');
  const hostIds = await rules.bookableHostIds(actor);
  return { hasHost: hostIds.length > 0, timezone: rules.TIMEZONE, slots: await openSlots(hostIds, now, { peopleIds: [actor.id] }) };
}

module.exports = { listMine, publish, update, withdraw, openSlots, listAvailable };
