// Requirements: 149–155 — shared rules for office hours and meetings

const mongoose = require('mongoose');
const config = require('../config/env');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const User = require('../models/User');
const Meeting = require('../models/Meeting');
const ServiceError = require('../utils/serviceError');

const TIMEZONE = config.UNIVERSITY_TIMEZONE || 'Africa/Cairo';
const HOST_ROLES = ['ADVISOR', 'COORDINATOR'];

const fail = (status, message) => {
  throw new ServiceError(status, message);
};

const requireId = (value, what) => {
  if (!mongoose.Types.ObjectId.isValid(value)) fail(404, `${what} not found.`);
  return value;
};

const formatDateTime = (date) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(date));

const modeLabel = (mode) => (mode === 'online' ? 'online' : 'in person');

const cleanText = (value, max, label, { required = false } = {}) => {
  const text = String(value ?? '').trim();
  if (required && !text) fail(400, `${label} is required.`);
  if (text.length > max) fail(400, `${label} cannot be longer than ${max} characters.`);
  return text;
};

/**
 * The signed-in person: their account, and the advisor or student profile that goes with it.
 * Meetings are for advising students, advisors and coordinators only.
 */
async function loadActor(userId) {
  const user = await User.findById(userId).select('fullName email role status').lean();
  if (!user) fail(401, 'Account not found.');
  const actor = { id: String(user._id), user, role: user.role, student: null, advisor: null };
  if (user.role === 'STUDENT') {
    actor.student = await Student.findOne({ user: user._id }).select('studentId studentType enrollmentStatus advisor').lean();
    if (actor.student?.studentType !== 'ADVISING') fail(403, 'Meetings are available to advising students only.');
  } else if (user.role === 'ADVISOR') {
    actor.advisor = await Advisor.findOne({ user: user._id }).select('status').lean();
    if (!actor.advisor || actor.advisor.status !== 'ACTIVE') fail(403, 'Advisor profile not found or no longer active.');
  } else if (user.role !== 'COORDINATOR') {
    fail(403, 'Meetings are not available to this account.');
  }
  return actor;
}

/**
 * Whose times a person may book: an advising student books their assigned advisor, an advisor books any active
 * coordinator. Coordinators book nobody.
 */
async function bookableHostIds(actor) {
  if (actor.role === 'STUDENT') {
    if (actor.student.enrollmentStatus !== 'ACTIVE' || !actor.student.advisor) return [];
    const advisor = await Advisor.findOne({ _id: actor.student.advisor, status: 'ACTIVE' }).select('user').lean();
    if (!advisor) return [];
    const users = await User.find({ _id: advisor.user, status: 'ACTIVE' }).distinct('_id');
    return users.map(String);
  }
  if (actor.role === 'ADVISOR') {
    const users = await User.find({ role: 'COORDINATOR', status: 'ACTIVE' }).distinct('_id');
    return users.map(String);
  }
  return [];
}

/** True when the person already has a scheduled meeting, as host or guest, that overlaps the time. */
async function isBusy(userId, startsAt, endsAt, exceptMeetingId = null) {
  return Boolean(await Meeting.exists({
    status: 'Scheduled',
    $or: [{ host: userId }, { guest: userId }],
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
    ...(exceptMeetingId && { _id: { $ne: exceptMeetingId } }),
  }));
}

module.exports = {
  TIMEZONE, HOST_ROLES, fail, requireId, formatDateTime, modeLabel, cleanText, loadActor, bookableHostIds, isBusy,
};
