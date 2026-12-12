// Requirements: 150, 151, 154, 155 — booking meetings, changing them and recording what happened

const mongoose = require('mongoose');
const Meeting = require('../models/Meeting');
const OfficeHourSlot = require('../models/OfficeHourSlot');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const { MEETING_ATTENDANCE, CHANGE_REQUEST_TYPES } = require('../constants/statuses');
const calendarService = require('./calendarService');
const calendar = require('./meetingCalendarService');
const officeHours = require('./officeHourService');
const notices = require('./meetingNotificationService');
const templates = require('./notificationTemplates');
const rules = require('./meetingRules');

const { fail, cleanText, formatDateTime, modeLabel } = rules;
const MAX_FOLLOW_UPS = 20;
const same = (a, b) => String(a) === String(b);

// ------------------------------------------------------------------- access

/**
 * What the signed-in person may do with a meeting. A student meeting stays with the student's current advisor
 * (like Req. 14): an advisor who loses the student loses the meeting. Coordinators read student meetings.
 */
function accessOf(actor, meeting, student, now) {
  const isGuest = same(meeting.guest?._id || meeting.guest, actor.id);
  const ownsHost = same(meeting.host?._id || meeting.host, actor.id);
  const studentMeeting = meeting.guestRole === 'STUDENT';
  const assigned = Boolean(actor.advisor && student?.advisor && same(student.advisor, actor.advisor._id));
  // A Coordinator hosting a student (a Coordinator meeting request, Req. 161) is the host too.
  const isHost = ownsHost && (!studentMeeting || assigned || meeting.hostRole === 'COORDINATOR');
  const isParticipant = isGuest || isHost;
  const canView = isParticipant || assigned || actor.role === 'COORDINATOR';
  const canChange = isParticipant && meeting.status === 'Scheduled' && meeting.startsAt > now;
  return {
    isGuest,
    isHost,
    isParticipant,
    canView,
    canChange,
    canRecord: isHost && meeting.status === 'Scheduled' && meeting.startsAt <= now,
    // A student's actions go to their current advisor, even when another advisor hosted the meeting.
    canReview: studentMeeting ? assigned : ownsHost,
    canSeeNotes: canView && actor.role !== 'STUDENT',
  };
}

async function studentOf(meeting) {
  return meeting.student ? Student.findById(meeting.student).select('studentId advisor user').lean() : null;
}

async function load(userId, meetingId, now) {
  const actor = await rules.loadActor(userId);
  const meeting = await Meeting.findById(rules.requireId(meetingId, 'Meeting'));
  if (!meeting) fail(404, 'Meeting not found.');
  const student = await studentOf(meeting);
  const access = accessOf(actor, meeting, student, now);
  if (!access.canView) fail(403, 'This meeting is not yours.');
  return { actor, meeting, student, access };
}

function assertChangeable(access) {
  if (!access.isParticipant) fail(403, 'Only the two people in the meeting can change it.');
  if (!access.canChange) fail(409, 'Only an upcoming meeting can be changed.');
}

// -------------------------------------------------------------------- views

function displayStatus(meeting, now) {
  if (meeting.status === 'Cancelled') return 'Cancelled';
  if (meeting.attendance) return meeting.attendance;
  return meeting.startsAt <= now ? 'Awaiting record' : 'Scheduled';
}

async function namesFor(ids) {
  const users = await User.find({ _id: { $in: ids.filter(Boolean) } }).select('fullName').lean();
  return new Map(users.map((user) => [String(user._id), user.fullName]));
}

function summaryView(meeting, names, student, access, now) {
  const person = (id, role) => ({ id: String(id), name: names.get(String(id)) || '—', role });
  const hostSide = access.isGuest ? false : same(meeting.host, access.actorId);
  return {
    id: String(meeting._id),
    startsAt: meeting.startsAt,
    endsAt: meeting.endsAt,
    mode: meeting.mode,
    location: meeting.location,
    reason: meeting.reason,
    status: meeting.status,
    displayStatus: displayStatus(meeting, now),
    host: person(meeting.host, meeting.hostRole),
    guest: { ...person(meeting.guest, meeting.guestRole), studentId: student?.studentId || null },
    // The other person, as seen by whoever is looking.
    withName: names.get(String(hostSide ? meeting.guest : meeting.host)) || '—',
  };
}

/** The time a meeting is booked in, with the modes it was published with. */
const timeOf = (meeting) => OfficeHourSlot.findById(meeting.slot).select('modes location').lean();

/**
 * The other mode, or null when the time was published with one mode only. Online also needs the host's calendar.
 */
async function switchOptionOf(meeting, slot) {
  const mode = meeting.mode === 'online' ? 'in_person' : 'online';
  if (!slot?.modes.includes(mode)) return null;
  const available = mode !== 'online' || (await calendarService.isConnected(meeting.host));
  return { mode, available, reason: available ? '' : 'Online needs the host to connect Google Calendar.' };
}

async function detailView(actor, meeting, student, access, now) {
  const ids = [meeting.host, meeting.guest, meeting.cancelledBy, ...meeting.history.map((h) => h.by)];
  const names = await namesFor(ids);
  const slot = await timeOf(meeting);
  const [followUpList] = await followUpViews([{ meeting, reviewer: await reviewerOf(meeting, student) }]);
  return {
    ...summaryView(meeting, names, student, { ...access, actorId: actor.id }, now),
    timezone: rules.TIMEZONE,
    meetLink: meeting.mode === 'online' ? meeting.meetLink : null,
    meetStatus: meeting.meetStatus,
    cancelledByName: meeting.status === 'Cancelled' ? names.get(String(meeting.cancelledBy)) || 'The system' : null,
    cancelReason: meeting.cancelReason,
    switchOption: access.canChange ? await switchOptionOf(meeting, slot) : null,
    attendance: access.canSeeNotes || access.isGuest ? meeting.attendance : null,
    notes: access.canSeeNotes ? meeting.notes : undefined,
    followUps: followUpList,
    history: meeting.history.map((h) => ({
      action: h.action, at: h.at, detail: h.detail, by: h.by ? names.get(String(h.by)) || '—' : 'The system',
    })),
    permissions: {
      isHost: access.isHost,
      isParticipant: access.isParticipant,
      canChange: access.canChange,
      canRecord: access.canRecord,
      canSubmitFollowUps: access.isGuest,
      canReviewFollowUps: access.canReview,
      canSeeNotes: access.canSeeNotes,
    },
  };
}

// Req. 151 — one meeting, as the signed-in person may see it.
async function getOne(userId, meetingId, now = new Date()) {
  const { actor, meeting, student, access } = await load(userId, meetingId, now);
  return detailView(actor, meeting, student, access, now);
}

/**
 * Reqs. 151, 154, 155 — my meetings (history included). An advisor also sees the meetings of the students assigned to
 * them now. `scope=students` is the coordinator's read-only view of every student meeting.
 */
async function list(userId, { scope = 'mine' } = {}, now = new Date()) {
  const actor = await rules.loadActor(userId);
  let filter;
  if (scope === 'students') {
    if (actor.role !== 'COORDINATOR') fail(403, 'Only coordinators see all student meetings.');
    filter = { guestRole: 'STUDENT' };
  } else if (actor.role === 'STUDENT') {
    filter = { guest: actor.id };
  } else if (actor.role === 'ADVISOR') {
    const assigned = await Student.find({ advisor: actor.advisor._id }).distinct('_id');
    filter = { $or: [{ guest: actor.id }, { student: { $in: assigned } }] };
  } else {
    filter = { host: actor.id };
  }
  const meetings = await Meeting.find(filter).sort({ startsAt: -1 });
  const names = await namesFor(meetings.flatMap((m) => [m.host, m.guest]));
  const students = await Student.find({ _id: { $in: meetings.map((m) => m.student).filter(Boolean) } })
    .select('studentId advisor').lean();
  const byId = new Map(students.map((s) => [String(s._id), s]));
  const rows = meetings.map((meeting) => {
    const student = byId.get(String(meeting.student)) || null;
    return { meeting, student, access: accessOf(actor, meeting, student, now) };
  });
  // What the tables need for their reschedule, switch and cancel icons, read once for the meetings that can change.
  const changeable = rows.filter((row) => row.access.canChange);
  const slots = await OfficeHourSlot.find({ _id: { $in: changeable.map((row) => row.meeting.slot) } }).select('modes').lean();
  const slotById = new Map(slots.map((slot) => [String(slot._id), slot]));
  return Promise.all(rows.map(async ({ meeting, student, access }) => ({
    ...summaryView(meeting, names, student, { ...access, actorId: actor.id }, now),
    isHost: access.isHost,
    canChange: access.canChange,
    switchOption: access.canChange ? await switchOptionOf(meeting, slotById.get(String(meeting.slot))) : null,
  })));
}

// ------------------------------------------------------------------ follow-ups

const DISCUSSION_NOTE = 'Required follow up meeting';
const OLD_STATUSES = { Done: 'Completed', 'Meeting Booked': 'Under Review' };
const statusOf = (followUp) => OLD_STATUSES[followUp.status] || followUp.status;

const followUpView = (f) => ({
  id: String(f._id),
  text: f.text,
  dueDate: f.dueDate,
  status: statusOf(f),
  note: f.note || '',
  feedback: f.feedback || '',
  submittedAt: f.submittedAt || null,
});

// Who may review: the decision, the statuses it applies to and what it leads to.
const DECISIONS = {
  accept: { from: ['Open', 'Under Review', 'Needs Meeting'], to: 'Completed', history: 'Follow-up completed' },
  reject: { from: ['Open', 'Under Review', 'Needs Meeting'], to: 'Rejected', history: 'Follow-up rejected' },
  meeting: { from: ['Open', 'Under Review'], to: 'Needs Meeting', history: 'Meeting requested' },
};

/**
 * Reqs. 188, 189 — the views of the follow-ups of some meetings, each with the date of its linked discussion and the
 * meetings that can still be linked: between the same two people, starting after the discussion was asked for.
 */
async function followUpViews(entries) {
  const asked = entries.flatMap(({ meeting }) => meeting.followUps).some((f) => f.linkedMeeting);
  const booked = asked
    ? await Meeting.find({ guest: { $in: entries.map(({ meeting }) => meeting.guest) }, status: 'Scheduled' })
      .select('startsAt').lean()
    : [];
  return entries.map(({ meeting, reviewer }) => meeting.followUps.map((f) => ({
    ...followUpView(f),
    linkedMeetingId: f.linkedMeeting ? String(f.linkedMeeting) : null,
    linkedMeetingAt: booked.find((b) => same(b._id, f.linkedMeeting))?.startsAt || null,
    // Whose open times its discussion is booked from.
    reviewerId: reviewer ? String(reviewer) : null,
  })));
}

/** The user who reviews: the student's current advisor, or the coordinator who hosted the meeting. */
async function reviewerOf(meeting, student) {
  if (meeting.guestRole !== 'STUDENT') return meeting.host;
  const advisor = student?.advisor ? await Advisor.findById(student.advisor).select('user').lean() : null;
  return advisor?.user || null;
}

// Reqs. 155, 185 — the follow-up actions assigned to me, and those I review.
async function followUps(userId, now = new Date()) {
  const actor = await rules.loadActor(userId);
  const withFollowUps = { 'followUps.0': { $exists: true } };
  const find = (filter) => Meeting.find({ ...filter, ...withFollowUps }).sort({ startsAt: -1 }).lean();

  const assigned = actor.role === 'COORDINATOR' ? [] : await find({ guest: actor.id });
  let reviewing = [];
  if (actor.role === 'ADVISOR') {
    reviewing = await find({ student: { $in: await Student.find({ advisor: actor.advisor._id }).distinct('_id') } });
  } else if (actor.role === 'COORDINATOR') {
    reviewing = await find({ host: actor.id });
  }

  let myAdvisor = null;
  if (actor.role === 'STUDENT') {
    const me = await Student.findOne({ user: actor.id }).select('advisor').lean();
    myAdvisor = me?.advisor ? (await Advisor.findById(me.advisor).select('user').lean())?.user : null;
  }
  const everyone = [...assigned, ...reviewing];
  const names = await namesFor(everyone.flatMap((m) => [m.host, m.guest]));
  const views = await followUpViews([
    ...assigned.map((meeting) => ({ meeting, reviewer: meeting.guestRole === 'STUDENT' ? myAdvisor : meeting.host })),
    ...reviewing.map((meeting) => ({ meeting, reviewer: actor.id })),
  ]);

  const rows = (meetings, offset, otherSideOf) => meetings.flatMap((meeting, index) => views[offset + index].map((view) => ({
    ...view,
    meetingId: String(meeting._id),
    meetingStartsAt: meeting.startsAt,
    withName: names.get(String(otherSideOf(meeting))) || '—',
  })));

  return {
    assigned: rows(assigned, 0, (m) => m.host),
    toReview: rows(reviewing, assigned.length, (m) => m.guest),
  };
}

async function loadFollowUp(userId, meetingId, followUpId, now) {
  const context = await load(userId, meetingId, now);
  const followUp = context.meeting.followUps.id(rules.requireId(followUpId, 'Follow-up action'));
  if (!followUp) fail(404, 'Follow-up action not found.');
  return { ...context, followUp };
}

/**
 * Req. 189 — booking the discussion sends every action that was waiting for it to review: all of a student's, and for an
 * advisor those of the coordinator being booked.
 */
async function submitDiscussed(actor, booked, now) {
  const sources = await Meeting.find({
    guest: actor.id,
    'followUps.status': 'Needs Meeting',
    ...(booked.guestRole === 'ADVISOR' && { host: booked.host }),
  });
  for (const source of sources) {
    for (const followUp of source.followUps.filter((f) => f.status === 'Needs Meeting')) {
      Object.assign(followUp, { status: 'Under Review', note: DISCUSSION_NOTE, linkedMeeting: booked._id, submittedAt: now });
      addHistory(source, 'Follow-up submitted', actor.id, `${followUp.text}, meeting booked`);
    }
    // eslint-disable-next-line no-await-in-loop
    await source.save();
  }
}

// Reqs. 184, 189 — whoever the action was assigned to sends it for review, also without the meeting asked for.
async function submitFollowUp(userId, meetingId, followUpId, body, now = new Date()) {
  const { actor, meeting, student, access, followUp } = await loadFollowUp(userId, meetingId, followUpId, now);
  if (!access.isGuest) fail(403, 'Only the person the action was assigned to submits it.');
  if (!['Open', 'Needs Meeting'].includes(statusOf(followUp))) fail(409, `An action that is ${statusOf(followUp)} cannot be submitted.`);
  Object.assign(followUp, { status: 'Under Review', note: cleanText(body.note, 500, 'A note'), submittedAt: now, feedback: '', linkedMeeting: null });
  addHistory(meeting, 'Follow-up submitted', actor.id, followUp.text);
  await meeting.save();

  const reviewer = await reviewerOf(meeting, student);
  if (reviewer) {
    await notices.toUser(reviewer, templates.followUpSubmitted({ name: actor.user.fullName, text: followUp.text }), meeting, { email: false });
  }
  return getOne(userId, meetingId, now);
}

// Reqs. 186–188 — accept, reject with a new action, or ask for another meeting.
async function reviewFollowUp(userId, meetingId, followUpId, body, now = new Date()) {
  const { actor, meeting, access, followUp } = await loadFollowUp(userId, meetingId, followUpId, now);
  if (!access.canReview) fail(403, 'Only the advisor or coordinator responsible for this action reviews it.');
  const decision = Object.hasOwn(DECISIONS, body.decision) ? DECISIONS[body.decision] : null;
  if (!decision) fail(400, 'Accept, reject or ask for a meeting.');
  if (!decision.from.includes(statusOf(followUp))) fail(409, `This cannot be done to an action that is ${statusOf(followUp)}.`);
  const feedback = cleanText(body.feedback, 500, 'Feedback');

  let next = null;
  if (body.decision === 'reject') {
    if (meeting.followUps.length >= MAX_FOLLOW_UPS) fail(409, `A meeting has at most ${MAX_FOLLOW_UPS} follow-up actions.`);
    next = {
      text: cleanText(body.nextText, 500, 'The new follow-up action', { required: true }),
      dueDate: readDueDate(body.nextDueDate, now),
    };
  }
  Object.assign(followUp, { status: decision.to, feedback, reviewedAt: now, ...(body.decision === 'meeting' && { linkedMeeting: null }) });
  if (next) meeting.followUps.push(next);
  addHistory(meeting, decision.history, actor.id, followUp.text);
  await meeting.save();

  await notices.toUser(meeting.guest, templates.followUpReviewed({
    name: actor.user.fullName, text: followUp.text, decision: body.decision, next: next?.text, feedback,
  }), meeting, { email: body.decision !== 'accept' });
  return getOne(userId, meetingId, now);
}

// ------------------------------------------------------------------ notices

async function nameOf(userId) {
  return (await User.findById(userId).select('fullName').lean())?.fullName || 'The other participant';
}

const otherSide = (meeting, userId) => (same(meeting.host, userId) ? meeting.guest : meeting.host);

const addHistory = (meeting, action, by, detail = '') => meeting.history.push({ action, by, detail });

const releaseSlot = (slotId, status = 'Open') =>
  OfficeHourSlot.updateOne({ _id: slotId }, { $set: { status, meeting: null } });

// ------------------------------------------------------------------ booking

// Req. 150
// `allowHostIds`: extra hosts, only from server code: a Coordinator meeting request lets its advisor or student book
// that Coordinator's times (Req. 161). It never comes from the request body.
async function book(userId, body, now = new Date(), { allowHostIds = [] } = {}) {
  const actor = await rules.loadActor(userId);
  if (actor.role === 'COORDINATOR') fail(403, 'Coordinators do not book meetings.');
  const slot = await OfficeHourSlot.findById(rules.requireId(body.slotId, 'Office hour time')).lean();
  const hostIds = [...(await rules.bookableHostIds(actor)), ...allowHostIds.map(String)];
  if (!slot || !hostIds.includes(String(slot.host))) fail(404, 'Office hour time not found.');
  if (slot.status !== 'Open' || slot.startsAt <= now) fail(409, 'This time is no longer available.');
  const { mode } = body;
  if (!slot.modes.includes(mode)) fail(400, 'Choose a mode this time offers: online or in person.');
  if (mode === 'online' && !(await calendarService.isConnected(slot.host))) {
    fail(409, 'Online booking is not available for this time because the host has no connected Google Calendar.');
  }
  const reason = cleanText(body.reason, 500, 'A reason for the meeting', { required: true });
  if (await rules.isBusy(actor.id, slot.startsAt, slot.endsAt)) fail(409, 'You already have a meeting at this time.');
  if (await rules.isBusy(slot.host, slot.startsAt, slot.endsAt)) fail(409, 'The host already has a meeting at this time.');

  const meetingId = new mongoose.Types.ObjectId();
  const claimed = await OfficeHourSlot.updateOne({ _id: slot._id, status: 'Open' }, { $set: { status: 'Booked', meeting: meetingId } });
  if (!claimed.modifiedCount) fail(409, 'This time is no longer available.');
  try {
    await Meeting.create({
      _id: meetingId,
      slot: slot._id,
      host: slot.host,
      hostRole: slot.hostRole,
      guest: actor.id,
      guestRole: actor.role === 'STUDENT' ? 'STUDENT' : 'ADVISOR',
      student: actor.student?._id || null,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      mode,
      location: mode === 'in_person' ? slot.location : '',
      reason,
      meetStatus: mode === 'online' ? 'Pending' : 'None',
      timeSetAt: now,
      history: [{ action: 'Booked', by: actor.id, at: now, detail: `${modeLabel(mode)}, ${formatDateTime(slot.startsAt)}` }],
    });
    // Two bookings of overlapping times made at the same moment: the earlier meeting stays.
    const clash = await Meeting.exists({
      _id: { $lt: meetingId }, guest: actor.id, status: 'Scheduled',
      startsAt: { $lt: slot.endsAt }, endsAt: { $gt: slot.startsAt },
    });
    if (clash) fail(409, 'You already have a meeting at this time.');
  } catch (err) {
    await Meeting.deleteOne({ _id: meetingId });
    await releaseSlot(slot._id);
    throw err;
  }

  await submitDiscussed(actor, await Meeting.findById(meetingId).lean(), now);
  const meeting = await calendar.syncMeeting(meetingId);
  const base = { when: formatDateTime(meeting.startsAt), mode: modeLabel(meeting.mode), where: calendar.whereText(meeting) };
  await notices.toUser(meeting.host, templates.meetingBooked({ ...base, name: actor.user.fullName, reason }), meeting);
  await notices.toUser(meeting.guest, templates.meetingBookingConfirmed({ ...base, name: await nameOf(meeting.host) }), meeting);
  return getOne(userId, meetingId, now);
}

// ------------------------------------------------------------------ changes

/** Cancels and releases the times. `slotStatus` says what happens to the booked time. */
async function applyCancel(meeting, { by, reason, slotStatus, now }) {
  const claimed = await Meeting.updateOne({ _id: meeting._id, status: 'Scheduled' }, { $set: { status: 'Cancelled' } });
  if (!claimed.modifiedCount) return null;
  // Req. 189 — actions still to be discussed in this meeting need another one.
  await Meeting.updateMany(
    { 'followUps.linkedMeeting': meeting._id },
    { $set: { 'followUps.$[f].status': 'Needs Meeting', 'followUps.$[f].linkedMeeting': null } },
    { arrayFilters: [{ 'f.linkedMeeting': meeting._id, 'f.status': { $in: ['Under Review', 'Meeting Booked'] } }] }
  );
  const fresh = await Meeting.findById(meeting._id);
  fresh.cancelledBy = by;
  fresh.cancelReason = reason;
  fresh.cancelledAt = now;
  fresh.revision += 1;
  fresh.calendarAttempts = 0;
  addHistory(fresh, 'Cancelled', by, reason);
  await fresh.save();
  await releaseSlot(fresh.slot, slotStatus);
  return calendar.syncMeeting(fresh._id);
}

// Req. 151 — either side cancels at once; the other is told.
async function cancel(userId, meetingId, body, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  assertChangeable(access);
  const reason = cleanText(body.reason, 500, 'A reason for cancelling', { required: access.isHost });
  // A time the student gives up is bookable again; a time the host gives up is withdrawn.
  const cancelled = await applyCancel(meeting, { by: actor.id, reason, slotStatus: access.isHost ? 'Withdrawn' : 'Open', now });
  if (!cancelled) fail(409, 'This meeting is already cancelled.');
  await notices.toUser(otherSide(cancelled, actor.id), templates.meetingCancelled({
    name: actor.user.fullName, when: formatDateTime(cancelled.startsAt), reason,
  }), cancelled);
  return getOne(userId, meetingId, now);
}

// Req. 151 — the open times a meeting can move to: the same host's.
async function rescheduleSlots(userId, meetingId, now = new Date()) {
  const { meeting, access } = await load(userId, meetingId, now);
  assertChangeable(access);
  return officeHours.openSlots([meeting.host], now, { peopleIds: [meeting.guest], exceptMeetingId: meeting._id });
}

/**
 * Moves a meeting to another time, in memory: the new time is booked and the old one released. A time the host asked to
 * leave is withdrawn, otherwise it can be booked again (like a cancellation).
 */
async function moveTo(meeting, { slot, startsAt, endsAt }, movedBy, now) {
  const oldSlot = meeting.slot;
  Object.assign(meeting, { slot, startsAt, endsAt, timeSetAt: now, reminders: [] });
  await OfficeHourSlot.updateOne({ _id: slot }, { $set: { status: 'Booked', meeting: meeting._id } });
  await releaseSlot(oldSlot, same(movedBy, meeting.host) ? 'Withdrawn' : 'Open');
}

// Req. 151 — either side moves the meeting to another open time of the host at once; the other is told.
async function reschedule(actor, meeting, body, now) {
  const target = await OfficeHourSlot.findById(rules.requireId(body.slotId, 'Office hour time')).lean();
  if (!target || !same(target.host, meeting.host)) fail(404, 'Office hour time not found.');
  if (target.status !== 'Open' || target.startsAt <= now) fail(409, 'This time is no longer available.');
  const mode = body.mode || meeting.mode;
  if (!target.modes.includes(mode)) fail(400, `The new time is not offered ${modeLabel(mode)}. Choose another mode.`);
  if (mode === 'online' && !(await calendarService.isConnected(meeting.host))) {
    fail(409, 'Online is not available because the host has no connected Google Calendar.');
  }
  for (const userId of [meeting.host, meeting.guest]) {
    // eslint-disable-next-line no-await-in-loop
    if (await rules.isBusy(userId, target.startsAt, target.endsAt, meeting._id)) {
      fail(409, 'One of you already has a meeting at the new time.');
    }
  }
  const claimed = await OfficeHourSlot.updateOne({ _id: target._id, status: 'Open' }, { $set: { status: 'Booked', meeting: meeting._id } });
  if (!claimed.modifiedCount) fail(409, 'This time is no longer available.');
  // Nothing may have changed the meeting since it was read.
  const fresh = await Meeting.findOne({ _id: meeting._id, status: 'Scheduled', slot: meeting.slot });
  if (!fresh) {
    await releaseSlot(target._id);
    fail(409, 'This meeting was just changed. Reload it and try again.');
  }
  const previous = fresh.startsAt;
  await moveTo(fresh, { slot: target._id, startsAt: target.startsAt, endsAt: target.endsAt }, actor.id, now);
  fresh.mode = mode;
  fresh.location = mode === 'in_person' ? target.location : '';
  fresh.revision += 1;
  fresh.calendarAttempts = 0;
  addHistory(fresh, 'Rescheduled', actor.id, `${modeLabel(mode)}, ${formatDateTime(target.startsAt)}`);
  await fresh.save();

  const synced = await calendar.syncMeeting(fresh._id);
  await notices.toUser(otherSide(synced, actor.id), templates.meetingRescheduled({
    name: actor.user.fullName, previous: formatDateTime(previous), when: formatDateTime(synced.startsAt),
    mode: modeLabel(synced.mode), where: calendar.whereText(synced),
  }), synced);
}

// Req. 151 — either side switches between online and in person at once, when the time offers both; the other is told.
async function switchMode(actor, meeting, body) {
  const { mode } = body;
  if (!['online', 'in_person'].includes(mode) || mode === meeting.mode) fail(400, 'Choose the other meeting mode.');
  const slot = await timeOf(meeting);
  if (!slot?.modes.includes(mode)) {
    fail(409, `This time is ${modeLabel(meeting.mode).toLowerCase()} only, so the meeting cannot be switched.`);
  }
  if (mode === 'online' && !(await calendarService.isConnected(meeting.host))) {
    fail(409, 'Online is not available because the host has no connected Google Calendar.');
  }
  const location = mode === 'in_person' ? slot.location : '';
  const fresh = await Meeting.findOne({ _id: meeting._id, status: 'Scheduled', mode: meeting.mode, slot: meeting.slot });
  if (!fresh) fail(409, 'This meeting was just changed. Reload it and try again.');
  fresh.mode = mode;
  fresh.location = location;
  fresh.revision += 1;
  fresh.calendarAttempts = 0;
  addHistory(fresh, 'Mode switched', actor.id, `${modeLabel(mode)}, ${formatDateTime(fresh.startsAt)}`);
  await fresh.save();

  const synced = await calendar.syncMeeting(fresh._id);
  await notices.toUser(otherSide(synced, actor.id), templates.meetingModeSwitched({
    name: actor.user.fullName, when: formatDateTime(synced.startsAt), mode: modeLabel(synced.mode), where: calendar.whereText(synced),
  }), synced);
}

// Req. 151 — a reschedule or a mode switch takes effect at once.
async function changeMeeting(userId, meetingId, body, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  assertChangeable(access);
  if (!CHANGE_REQUEST_TYPES.includes(body.type)) fail(400, 'Choose to reschedule or to switch the mode.');
  if (body.type === 'RESCHEDULE') await reschedule(actor, meeting, body, now);
  else await switchMode(actor, meeting, body);
  return getOne(userId, meetingId, now);
}

/**
 * Changes no longer wait for approval. A request saved before that is dropped: the meeting stays as it was, a held time
 * is freed and whoever asked is told.
 */
async function closeLeftoverRequests(now = new Date()) {
  const left = await Meeting.find({ changeRequest: { $ne: null } });
  for (const meeting of left) {
    const request = meeting.changeRequest;
    // eslint-disable-next-line no-await-in-loop
    const taken = await Meeting.updateOne({ _id: meeting._id, changeRequest: { $ne: null } }, { $set: { changeRequest: null } });
    if (!taken.modifiedCount) continue;
    // eslint-disable-next-line no-await-in-loop
    if (request.slot) await releaseSlot(request.slot);
    if (meeting.status !== 'Scheduled' || meeting.startsAt <= now) continue;
    // eslint-disable-next-line no-await-in-loop
    await notices.toUser(request.requestedBy, templates.meetingChangeClosed({
      // eslint-disable-next-line no-await-in-loop
      name: await nameOf(otherSide(meeting, request.requestedBy)), when: formatDateTime(meeting.startsAt),
    }), meeting);
  }
}

/** Why an upcoming meeting can no longer take place, and what happens to its time; null when it can. */
async function invalidReason(meeting) {
  const host = await User.findById(meeting.host).select('status').lean();
  const hostAdvisor = meeting.hostRole === 'ADVISOR' ? await Advisor.findOne({ user: meeting.host }).select('status').lean() : null;
  if (host?.status !== 'ACTIVE' || (meeting.hostRole === 'ADVISOR' && hostAdvisor?.status !== 'ACTIVE')) {
    return { reason: 'The host account is no longer active.', slotStatus: 'Withdrawn' };
  }
  const guest = await User.findById(meeting.guest).select('status').lean();
  if (guest?.status !== 'ACTIVE') return { reason: 'The other account is no longer active.', slotStatus: 'Open' };
  if (meeting.guestRole === 'ADVISOR') {
    const guestAdvisor = await Advisor.findOne({ user: meeting.guest }).select('status').lean();
    return guestAdvisor?.status === 'ACTIVE' ? null : { reason: 'The advisor is no longer active.', slotStatus: 'Open' };
  }
  const student = await Student.findById(meeting.student).select('studentType enrollmentStatus advisor').lean();
  if (student?.studentType !== 'ADVISING' || student.enrollmentStatus !== 'ACTIVE') {
    return { reason: 'The student is no longer an active advising student.', slotStatus: 'Open' };
  }
  if (meeting.hostRole === 'ADVISOR' && !same(student.advisor, hostAdvisor?._id)) return { reason: 'The assigned advisor changed.', slotStatus: 'Open' };
  return null;
}

// Req. 151 — an account or assignment change cancels the upcoming meeting, and whoever is still active is told.
async function cancelInvalid(now = new Date()) {
  const upcoming = await Meeting.find({ status: 'Scheduled', startsAt: { $gt: now } });
  for (const meeting of upcoming) {
    // eslint-disable-next-line no-await-in-loop
    const invalid = await invalidReason(meeting);
    if (!invalid) continue;
    // eslint-disable-next-line no-await-in-loop
    const cancelled = await applyCancel(meeting, { by: null, ...invalid, now });
    if (!cancelled) continue;
    for (const userId of [cancelled.host, cancelled.guest]) {
      // eslint-disable-next-line no-await-in-loop
      await notices.toUser(userId, templates.meetingCancelled({
        // eslint-disable-next-line no-await-in-loop
        name: await nameOf(otherSide(cancelled, userId)), when: formatDateTime(cancelled.startsAt), reason: invalid.reason,
      }), cancelled);
    }
  }
}

// ------------------------------------------------------------------ records

/** A new or changed due date is today or later (university time); one an action already has may have passed. */
function readDueDate(value, now, current = null) {
  const dueDate = value || null;
  if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(Date.parse(dueDate)))) {
    fail(400, 'A follow-up due date must be a date (YYYY-MM-DD).');
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: rules.TIMEZONE }).format(now);
  if (dueDate && dueDate !== current && dueDate < today) fail(400, 'A follow-up due date cannot be in the past.');
  return dueDate;
}

/**
 * The record sets the open actions. One that was submitted or reviewed is kept as it is: its status changes only
 * through a submission or a review (Reqs. 184–188).
 */
function readFollowUps(value, current, now) {
  if (!Array.isArray(value) || value.length > MAX_FOLLOW_UPS) fail(400, `Follow-up actions must be a list of at most ${MAX_FOLLOW_UPS}.`);
  const known = new Map(current.map((f) => [String(f._id), f]));
  const next = value.map((item) => {
    const before = known.get(String(item?.id));
    known.delete(String(item?.id));
    if (before && statusOf(before) !== 'Open') return before.toObject();
    return {
      ...(before && { _id: before._id, reminders: before.reminders }),
      text: cleanText(item?.text, 500, 'The text of a follow-up action', { required: true }),
      dueDate: readDueDate(item.dueDate, now, before?.dueDate),
    };
  });
  return [...next, ...[...known.values()].filter((f) => statusOf(f) !== 'Open').map((f) => f.toObject())];
}

// Req. 154 — the host records attendance or a no-show, notes and follow-up actions, from the start time on.
async function record(userId, meetingId, body, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  if (!access.isHost) fail(403, 'Only the host of the meeting records it.');
  if (!access.canRecord) fail(409, 'A meeting can be recorded once it has started, unless it was cancelled.');
  const attendance = body.attendance || null;
  if (attendance && !MEETING_ATTENDANCE.includes(attendance)) fail(400, 'Attendance is Attended or No-show.');
  if (meeting.attendance && attendance !== meeting.attendance) fail(409, 'Attendance cannot be changed once it is recorded.');
  const notes = cleanText(body.notes, 4000, 'Notes');
  const next = readFollowUps(body.followUps || [], meeting.followUps, now);
  const added = next.filter((f) => !f._id).length;

  meeting.attendance = attendance;
  meeting.notes = notes;
  meeting.followUps = next;
  addHistory(meeting, 'Record saved', actor.id, attendance || '');
  await meeting.save();
  if (added) {
    await notices.toUser(meeting.guest, templates.meetingFollowUps({
      name: actor.user.fullName, when: formatDateTime(meeting.startsAt), count: added,
    }), meeting, { email: false });
  }
  return getOne(userId, meetingId, now);
}

// Req. 153 — the calendar file of one meeting, for its two participants.
async function calendarFile(userId, meetingId, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  if (!access.isParticipant) fail(403, 'Only the two people in the meeting can download its calendar file.');
  return calendar.buildIcs(meeting, actor.id);
}

// Req. 153 — every upcoming meeting of a staff member in one file, those they host and those they booked.
async function upcomingCalendarFile(userId, now = new Date()) {
  const actor = await rules.loadActor(userId);
  const upcoming = await Meeting.find({ $or: [{ host: actor.id }, { guest: actor.id }], status: 'Scheduled', endsAt: { $gt: now } })
    .sort({ startsAt: 1 });
  if (!upcoming.length) fail(409, 'You have no upcoming meetings to download.');
  return calendar.buildIcsOfAll(upcoming, actor.id);
}

module.exports = {
  list, getOne, followUps, submitFollowUp, reviewFollowUp, book, cancel, rescheduleSlots, changeMeeting,
  closeLeftoverRequests, reviewerOf, cancelInvalid, record, calendarFile, upcomingCalendarFile,
};
