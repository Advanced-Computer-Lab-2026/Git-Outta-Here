// Requirements: 150, 151, 154, 155 — booking meetings, changing them and recording what happened

const mongoose = require('mongoose');
const Meeting = require('../models/Meeting');
const OfficeHourSlot = require('../models/OfficeHourSlot');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const { MEETING_ATTENDANCE, FOLLOW_UP_STATUSES, CHANGE_REQUEST_TYPES } = require('../constants/statuses');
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
  const isHost = ownsHost && (!studentMeeting || assigned);
  const isParticipant = isGuest || isHost;
  const canView = isParticipant || assigned || actor.role === 'COORDINATOR';
  const canChange = isParticipant && meeting.status === 'Scheduled' && meeting.startsAt > now;
  const request = meeting.changeRequest;
  const mine = request ? same(request.requestedBy, actor.id) : false;
  return {
    isGuest,
    isHost,
    isParticipant,
    canView,
    canChange,
    canRequestChange: canChange && !request,
    canDecide: canChange && Boolean(request) && !mine,
    canWithdrawRequest: canChange && mine,
    canRecord: isHost && meeting.status === 'Scheduled' && meeting.startsAt <= now,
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
    changePending: Boolean(meeting.changeRequest),
    needsMyAnswer: access.canDecide,
  };
}

async function detailView(actor, meeting, student, access, now) {
  const request = meeting.changeRequest;
  const ids = [meeting.host, meeting.guest, meeting.cancelledBy, request?.requestedBy, ...meeting.history.map((h) => h.by)];
  const names = await namesFor(ids);
  const slot = await OfficeHourSlot.findById(meeting.slot).select('location').lean();
  const otherMode = meeting.mode === 'online' ? 'in_person' : 'online';
  return {
    ...summaryView(meeting, names, student, { ...access, actorId: actor.id }, now),
    timezone: rules.TIMEZONE,
    meetLink: meeting.mode === 'online' ? meeting.meetLink : null,
    meetStatus: meeting.meetStatus,
    cancelledByName: meeting.status === 'Cancelled' ? names.get(String(meeting.cancelledBy)) || 'The system' : null,
    cancelReason: meeting.cancelReason,
    changeRequest: request ? {
      type: request.type,
      requestedByName: names.get(String(request.requestedBy)) || '—',
      requestedByMe: same(request.requestedBy, actor.id),
      startsAt: request.startsAt,
      endsAt: request.endsAt,
      mode: request.mode,
      location: request.location,
      needsLocation: access.canDecide && access.isHost && request.mode === 'in_person' && !request.location,
    } : null,
    switchOption: access.canRequestChange ? {
      mode: otherMode,
      available: otherMode === 'in_person' || await calendarService.isConnected(meeting.host),
      needsLocation: otherMode === 'in_person' && access.isHost && !slot?.location,
    } : null,
    attendance: access.canSeeNotes || access.isGuest ? meeting.attendance : null,
    notes: access.canSeeNotes ? meeting.notes : undefined,
    followUps: meeting.followUps.map((f) => ({ id: String(f._id), text: f.text, dueDate: f.dueDate, status: f.status })),
    history: meeting.history.map((h) => ({
      action: h.action, at: h.at, detail: h.detail, by: h.by ? names.get(String(h.by)) || '—' : 'The system',
    })),
    permissions: {
      isHost: access.isHost,
      isParticipant: access.isParticipant,
      canChange: access.canChange,
      canRequestChange: access.canRequestChange,
      canDecide: access.canDecide,
      canWithdrawRequest: access.canWithdrawRequest,
      canRecord: access.canRecord,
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
  return meetings.map((meeting) => {
    const student = byId.get(String(meeting.student)) || null;
    const access = accessOf(actor, meeting, student, now);
    return summaryView(meeting, names, student, { ...access, actorId: actor.id }, now);
  });
}

// Req. 155 — the follow-up actions assigned to me.
async function followUps(userId) {
  const actor = await rules.loadActor(userId);
  const meetings = await Meeting.find({ guest: actor.id, 'followUps.0': { $exists: true } }).sort({ startsAt: -1 }).lean();
  const names = await namesFor(meetings.map((m) => m.host));
  return meetings.flatMap((meeting) => meeting.followUps.map((f) => ({
    id: String(f._id),
    meetingId: String(meeting._id),
    meetingStartsAt: meeting.startsAt,
    withName: names.get(String(meeting.host)) || '—',
    text: f.text,
    dueDate: f.dueDate,
    status: f.status,
  })));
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
async function book(userId, body, now = new Date()) {
  const actor = await rules.loadActor(userId);
  if (actor.role === 'COORDINATOR') fail(403, 'Coordinators do not book meetings.');
  const slot = await OfficeHourSlot.findById(rules.requireId(body.slotId, 'Office hour time')).lean();
  const hostIds = await rules.bookableHostIds(actor);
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
  const fresh = await Meeting.findById(meeting._id);
  if (fresh.changeRequest?.slot) await releaseSlot(fresh.changeRequest.slot);
  fresh.changeRequest = null;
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
  return officeHours.openSlots([meeting.host], now);
}

async function rescheduleRequest(actor, meeting, body, now) {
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
  // The new time is held so nobody else books it while the answer is awaited.
  const held = await OfficeHourSlot.updateOne({ _id: target._id, status: 'Open' }, { $set: { status: 'Held', meeting: meeting._id } });
  if (!held.modifiedCount) fail(409, 'This time is no longer available.');
  return {
    type: 'RESCHEDULE', requestedBy: actor.id, slot: target._id, startsAt: target.startsAt, endsAt: target.endsAt,
    mode, location: mode === 'in_person' ? target.location : '', createdAt: now,
  };
}

async function switchRequest(actor, meeting, access, body, now) {
  const { mode } = body;
  if (!['online', 'in_person'].includes(mode) || mode === meeting.mode) fail(400, 'Choose the other meeting mode.');
  let location = '';
  if (mode === 'online') {
    if (!(await calendarService.isConnected(meeting.host))) {
      fail(409, 'Online is not available because the host has no connected Google Calendar.');
    }
  } else {
    const slot = await OfficeHourSlot.findById(meeting.slot).select('location').lean();
    location = slot?.location || '';
    // The host knows the office; when the time has none, the host gives it now or on accepting.
    if (access.isHost) {
      location = cleanText(body.location || location, 120, 'An office location', { required: true });
    }
  }
  return { type: 'SWITCH', requestedBy: actor.id, mode, location, createdAt: now };
}

const changeText = (request) => (request.type === 'RESCHEDULE'
  ? `move it to ${formatDateTime(request.startsAt)} (${modeLabel(request.mode)})`
  : `switch it to ${modeLabel(request.mode)}`);

// Req. 151 — a reschedule or a mode switch waits for the other side's answer.
async function requestChange(userId, meetingId, body, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  assertChangeable(access);
  if (!CHANGE_REQUEST_TYPES.includes(body.type)) fail(400, 'Choose to reschedule or to switch the mode.');
  if (meeting.changeRequest) fail(409, 'A change is already waiting for an answer.');
  const request = body.type === 'RESCHEDULE'
    ? await rescheduleRequest(actor, meeting, body, now)
    : await switchRequest(actor, meeting, access, body, now);

  const saved = await Meeting.findOneAndUpdate(
    { _id: meeting._id, status: 'Scheduled', changeRequest: null },
    { $set: { changeRequest: request }, $push: { history: { action: 'Change requested', by: actor.id, at: now, detail: changeText(request) } } },
    { new: true }
  );
  if (!saved) {
    if (request.slot) await releaseSlot(request.slot);
    fail(409, 'A change is already waiting for an answer.');
  }
  await notices.toUser(otherSide(saved, actor.id), templates.meetingChangeRequested({
    name: actor.user.fullName, when: formatDateTime(saved.startsAt), change: changeText(request),
  }), saved);
  return getOne(userId, meetingId, now);
}

/** Removes the pending request and frees the time it held. Returns the request, or null when someone was faster. */
async function takeRequest(meeting) {
  const before = await Meeting.findOneAndUpdate(
    { _id: meeting._id, status: 'Scheduled', 'changeRequest.createdAt': meeting.changeRequest.createdAt },
    { $set: { changeRequest: null } }
  );
  return before ? before.changeRequest : null;
}

async function checkAccept(meeting, access, body, now) {
  const request = meeting.changeRequest;
  if (request.mode === 'online' && !(await calendarService.isConnected(meeting.host))) {
    fail(409, 'This cannot be accepted: the host has no connected Google Calendar for an online meeting.');
  }
  let { location } = request;
  if (request.mode === 'in_person' && !location) {
    if (!access.isHost) fail(409, 'The host has to give the office location.');
    location = cleanText(body.location, 120, 'An office location', { required: true });
  }
  if (request.type === 'RESCHEDULE') {
    if (request.startsAt <= now) fail(409, 'The requested time has already passed.');
    for (const userId of [meeting.host, meeting.guest]) {
      // eslint-disable-next-line no-await-in-loop
      if (await rules.isBusy(userId, request.startsAt, request.endsAt, meeting._id)) {
        fail(409, 'One of you already has a meeting at the requested time.');
      }
    }
  }
  return location;
}

// Req. 151 — the other side accepts or declines.
async function decideChange(userId, meetingId, body, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  assertChangeable(access);
  if (!meeting.changeRequest) fail(409, 'No change is waiting for an answer.');
  if (!access.canDecide) fail(403, 'The other person has to answer your request.');
  if (!['accept', 'decline'].includes(body.decision)) fail(400, 'Choose accept or decline.');
  const accepting = body.decision === 'accept';
  const location = accepting ? await checkAccept(meeting, access, body, now) : '';

  const request = await takeRequest(meeting);
  if (!request) fail(409, 'This request was already answered.');
  const requester = request.requestedBy;
  const fresh = await Meeting.findById(meeting._id);

  if (!accepting) {
    if (request.slot) await releaseSlot(request.slot);
    addHistory(fresh, 'Change declined', actor.id, changeText(request));
    await fresh.save();
    await notices.toUser(requester, templates.meetingChangeDeclined({ name: actor.user.fullName, when: formatDateTime(fresh.startsAt) }), fresh);
    return getOne(userId, meetingId, now);
  }

  if (request.type === 'RESCHEDULE') {
    const oldSlot = fresh.slot;
    fresh.slot = request.slot;
    fresh.startsAt = request.startsAt;
    fresh.endsAt = request.endsAt;
    fresh.timeSetAt = now;
    fresh.reminders = [];
    await OfficeHourSlot.updateOne({ _id: request.slot }, { $set: { status: 'Booked', meeting: fresh._id } });
    // Like a cancellation: a time the host asked to leave is withdrawn, otherwise it can be booked again.
    await releaseSlot(oldSlot, same(requester, fresh.host) ? 'Withdrawn' : 'Open');
  }
  fresh.mode = request.mode;
  fresh.location = request.mode === 'in_person' ? location : '';
  fresh.revision += 1;
  fresh.calendarAttempts = 0;
  addHistory(fresh, request.type === 'RESCHEDULE' ? 'Rescheduled' : 'Mode switched', actor.id,
    `${modeLabel(fresh.mode)}, ${formatDateTime(fresh.startsAt)}`);
  await fresh.save();

  const synced = await calendar.syncMeeting(fresh._id);
  await notices.toUser(requester, templates.meetingChangeAccepted({
    name: actor.user.fullName, when: formatDateTime(synced.startsAt), mode: modeLabel(synced.mode), where: calendar.whereText(synced),
  }), synced);
  return getOne(userId, meetingId, now);
}

// Req. 151 — the requester takes the request back.
async function withdrawChange(userId, meetingId, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  assertChangeable(access);
  if (!access.canWithdrawRequest) fail(409, 'You have no pending request to withdraw.');
  const request = await takeRequest(meeting);
  if (!request) fail(409, 'This request was already answered.');
  if (request.slot) await releaseSlot(request.slot);
  await Meeting.updateOne({ _id: meeting._id }, { $push: { history: { action: 'Change withdrawn', by: actor.id, at: now, detail: changeText(request) } } });
  await notices.toUser(otherSide(meeting, actor.id), templates.meetingChangeClosed({
    name: actor.user.fullName, when: formatDateTime(meeting.startsAt), reason: 'was withdrawn',
  }), meeting);
  return getOne(userId, meetingId, now);
}

// Req. 151 — a request nobody answered before either time started lapses.
async function expireRequests(now = new Date()) {
  const due = await Meeting.find({
    status: 'Scheduled',
    changeRequest: { $ne: null },
    $or: [{ startsAt: { $lte: now } }, { 'changeRequest.startsAt': { $ne: null, $lte: now } }],
  });
  for (const meeting of due) {
    // eslint-disable-next-line no-await-in-loop
    const request = await takeRequest(meeting);
    if (!request) continue;
    // eslint-disable-next-line no-await-in-loop
    if (request.slot) await releaseSlot(request.slot);
    // eslint-disable-next-line no-await-in-loop
    await Meeting.updateOne({ _id: meeting._id }, { $push: { history: { action: 'Change expired', at: now, detail: changeText(request) } } });
    // eslint-disable-next-line no-await-in-loop
    await notices.toUser(request.requestedBy, templates.meetingChangeClosed({
      // eslint-disable-next-line no-await-in-loop
      name: await nameOf(otherSide(meeting, request.requestedBy)), when: formatDateTime(meeting.startsAt), reason: 'was not answered in time',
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
  if (!same(student.advisor, hostAdvisor?._id)) return { reason: 'The assigned advisor changed.', slotStatus: 'Open' };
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

function readFollowUps(value, current) {
  if (!Array.isArray(value) || value.length > MAX_FOLLOW_UPS) fail(400, `Follow-up actions must be a list of at most ${MAX_FOLLOW_UPS}.`);
  const known = new Set(current.map((f) => String(f._id)));
  return value.map((item) => {
    const text = cleanText(item?.text, 500, 'The text of a follow-up action', { required: true });
    const dueDate = item.dueDate || null;
    if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(Date.parse(dueDate)))) {
      fail(400, 'A follow-up due date must be a date (YYYY-MM-DD).');
    }
    const status = item.status || 'Open';
    if (!FOLLOW_UP_STATUSES.includes(status)) fail(400, 'A follow-up action is Open or Done.');
    return { ...(known.has(String(item.id)) && { _id: item.id }), text, dueDate, status };
  });
}

// Req. 154 — the host records attendance or a no-show, notes and follow-up actions, from the start time on.
async function record(userId, meetingId, body, now = new Date()) {
  const { actor, meeting, access } = await load(userId, meetingId, now);
  if (!access.isHost) fail(403, 'Only the host of the meeting records it.');
  if (!access.canRecord) fail(409, 'A meeting can be recorded once it has started, unless it was cancelled.');
  const attendance = body.attendance || null;
  if (attendance && !MEETING_ATTENDANCE.includes(attendance)) fail(400, 'Attendance is Attended or No-show.');
  const notes = cleanText(body.notes, 4000, 'Notes');
  const next = readFollowUps(body.followUps || [], meeting.followUps);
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

module.exports = {
  list, getOne, followUps, book, cancel, rescheduleSlots, requestChange, decideChange, withdrawChange,
  expireRequests, cancelInvalid, record, calendarFile,
};
