const mongoose = require('mongoose');
// Requirements: 153-160 — advisor feedback: ratings, feedback and problem reports, Coordinator meetings,
// the advisor ratings dashboard, advisor workload measures, automatic flags and the advisor history

const AcademicTerm = require('../models/AcademicTerm');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const DraftSchedule = require('../models/DraftSchedule');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const ActivityLog = require('../models/ActivityLog');
const AdvisorRating = require('../models/AdvisorRating');
const AdvisorFeedback = require('../models/AdvisorFeedback');
const CoordinatorMeeting = require('../models/CoordinatorMeeting');
const notificationService = require('./notificationService');
const calendarService = require('./calendarService');
const User = require('../models/User');

const DAY = 24 * 60 * 60 * 1000;
const CRITERIA = ['responsiveness', 'helpfulness', 'clarity', 'attitude'];
const MIN_RATINGS = 3; // Req. 157: fewer ratings show "Not enough ratings" and are left out of the all-advisor average

const FLAG_LABELS = {
  LOW_OVERALL: 'Overall average below 3',
  LOW_RESPONSIVENESS: 'Responsiveness below 2.5',
  LOW_HELPFULNESS: 'Helpfulness below 2.5',
  LOW_CLARITY: 'Clarity below 2.5',
  LOW_ATTITUDE: 'Attitude below 2.5',
  SLOW_SCHEDULES: 'Slow to send schedules for review',
  UNREVIEWED_PROBLEMS: '2 or more problem reports not reviewed',
};
// For each flag, whether a lower value is the better one (Req. 160 compares before and after a meeting)
const LOWER_IS_BETTER = { SLOW_SCHEDULES: true, UNREVIEWED_PROBLEMS: true };
// The flags that come from ratings (overall and each criterion), compared when the next term's ratings are in
const RATING_FLAG = (code) => code.startsWith('LOW_');

const round1 = (n) => (n === null || n === undefined || Number.isNaN(n) ? null : Math.round(n * 10) / 10);
const mean = (values) => {
  const list = values.filter((v) => typeof v === 'number' && !Number.isNaN(v));
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
};

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// ---- terms ----

async function listTerms() {
  return AcademicTerm.find({}).sort({ termStart: 1 }).lean();
}

async function activeTerm() {
  return (await AcademicTerm.findOne({ status: 'ACTIVE' }).sort({ termStart: -1 }).lean())
    || AcademicTerm.findOne({}).sort({ termStart: -1 }).lean();
}

async function termByName(name) {
  if (!name) return activeTerm();
  return AcademicTerm.findOne({ name }).lean();
}

// ---- Req. 153: ratings averages ----

/** Criterion and overall averages for a set of ratings, to one decimal (Req. 157's formulas). */
function ratingAverages(ratings) {
  const criteria = {};
  for (const key of CRITERIA) criteria[key] = mean(ratings.map((r) => r[key]));
  const overall = mean(CRITERIA.map((key) => criteria[key]));
  const rounded = {};
  for (const key of CRITERIA) rounded[key] = round1(criteria[key]);
  return { count: ratings.length, enough: ratings.length >= MIN_RATINGS, criteria: rounded, overall: round1(overall), rawOverall: overall, rawCriteria: criteria };
}

// ---- Req. 158: workload and responsiveness measures ----

async function advisorMeasures(advisorIds, term) {
  const students = await Student.find({ advisor: { $in: advisorIds }, studentType: 'ADVISING', enrollmentStatus: { $ne: 'INACTIVE' } })
    .select('advisor currentAdvisorAssignedAt').lean();
  const byAdvisor = new Map(advisorIds.map((id) => [String(id), []]));
  for (const s of students) byAdvisor.get(String(s.advisor))?.push(s);

  const studentIds = students.map((s) => s._id);
  const termStart = term ? new Date(term.termStart) : null;
  const termEnd = term ? new Date(term.termEnd) : null;
  const [drafts, slotChanges, reopened] = await Promise.all([
    term ? DraftSchedule.find({ term: term.name, student: { $in: studentIds }, sentForReviewAt: { $ne: null } }).select('student sentForReviewAt').lean() : [],
    term ? SlotChangeRequest.find({
      student: { $in: studentIds },
      $or: [{ term: term.name }, { term: { $in: [null, ''] }, createdAt: { $gte: termStart, $lte: termEnd } }],
    }).select('student').lean() : [],
    term ? ActivityLog.find({ studentId: { $in: studentIds }, action: 'REOPENED', actionDate: { $gte: termStart, $lte: termEnd } }).select('studentId').lean() : [],
  ]);

  const studentAdvisor = new Map(students.map((s) => [String(s._id), String(s.advisor)]));
  const studentById = new Map(students.map((s) => [String(s._id), s]));
  const result = new Map();
  for (const id of advisorIds) {
    const key = String(id);
    const mine = byAdvisor.get(key) || [];
    // Days are counted from the assignment, or the start of advising (the term start) if later, until the schedule
    // first reached Ready for Student Review. Schedules not sent yet are not counted.
    const days = drafts
      .filter((d) => studentAdvisor.get(String(d.student)) === key)
      .map((d) => {
        const s = studentById.get(String(d.student));
        const assigned = s?.currentAdvisorAssignedAt ? new Date(s.currentAdvisorAssignedAt) : termStart;
        const start = assigned && termStart && assigned > termStart ? assigned : termStart;
        return Math.max(0, (new Date(d.sentForReviewAt) - start) / DAY);
      });
    const changes = slotChanges.filter((r) => studentAdvisor.get(String(r.student)) === key).length;
    result.set(key, {
      assignedStudents: mine.length,
      avgDaysToReview: round1(mean(days)),
      schedulesSent: days.length,
      slotChangesPerStudent: mine.length ? round1(changes / mine.length) : null,
      reopened: reopened.filter((r) => studentAdvisor.get(String(r.studentId)) === key).length,
    });
  }
  return result;
}

// ---- Req. 159: flags ----

function flagsFor(row, allAdvisorDays) {
  const flags = [];
  if (row.ratings.enough) {
    if (row.ratings.overall !== null && row.ratings.overall < 3) flags.push({ code: 'LOW_OVERALL', value: row.ratings.overall });
    for (const key of CRITERIA) {
      const v = row.ratings.criteria[key];
      if (v !== null && v < 2.5) flags.push({ code: `LOW_${key.toUpperCase()}`, value: v });
    }
  }
  const days = row.measures.avgDaysToReview;
  if (days !== null && allAdvisorDays && days >= 1.5 * allAdvisorDays) flags.push({ code: 'SLOW_SCHEDULES', value: days });
  if (row.unreviewedProblems >= 2) flags.push({ code: 'UNREVIEWED_PROBLEMS', value: row.unreviewedProblems });
  return flags.map((f) => ({ ...f, label: FLAG_LABELS[f.code] }));
}

/**
 * Everything the dashboard shows for one term: each active advisor's ratings, measures and flags, plus the
 * all-advisor averages. Flags are worked out from the numbers each time, so they clear on their own.
 */
async function termOverview(term) {
  const advisors = await Advisor.find({ status: 'ACTIVE' }).populate('user', 'fullName email status').lean();
  const ids = advisors.map((a) => a._id);
  const [ratings, measures, unreviewed] = await Promise.all([
    term ? AdvisorRating.find({ term: term.name, advisor: { $in: ids } }).lean() : [],
    advisorMeasures(ids, term),
    AdvisorFeedback.aggregate([
      { $match: { kind: 'PROBLEM', reviewed: false, advisor: { $in: ids } } },
      { $group: { _id: '$advisor', count: { $sum: 1 } } },
    ]),
  ]);
  const unreviewedBy = new Map(unreviewed.map((u) => [String(u._id), u.count]));

  const rows = advisors.map((a) => ({
    advisorId: String(a._id),
    name: a.user?.fullName || 'Advisor',
    email: a.user?.email || '',
    ratings: ratingAverages(ratings.filter((r) => String(r.advisor) === String(a._id))),
    measures: measures.get(String(a._id)),
    unreviewedProblems: unreviewedBy.get(String(a._id)) || 0,
  }));

  // All-advisor averages: the average of the advisors' own averages, only advisors with enough ratings
  const counted = rows.filter((r) => r.ratings.enough);
  const allCriteria = {};
  for (const key of CRITERIA) allCriteria[key] = round1(mean(counted.map((r) => r.ratings.rawCriteria[key])));
  const allAdvisor = {
    criteria: allCriteria,
    overall: round1(mean(counted.map((r) => r.ratings.rawOverall))),
    advisorsCounted: counted.length,
    avgDaysToReview: round1(mean(rows.map((r) => r.measures.avgDaysToReview))),
  };

  for (const row of rows) {
    row.flags = flagsFor(row, allAdvisor.avgDaysToReview);
    delete row.ratings.rawCriteria;
    delete row.ratings.rawOverall;
  }
  return { term: term ? { id: String(term._id), name: term.name, termStart: term.termStart, termEnd: term.termEnd } : null, advisors: rows, allAdvisor };
}

// ---- Req. 157: dashboard ----

async function dashboard({ termName, advisorId } = {}) {
  const terms = await listTerms();
  const term = termName ? terms.find((t) => t.name === termName) : await activeTerm();
  if (termName && !term) throw httpError('Academic term not found', 404);

  const overview = await termOverview(term);
  if (advisorId) overview.advisors = overview.advisors.filter((a) => a.advisorId === String(advisorId));

  // Advisor history list (req. 165): all-time counts per advisor, so the list can link straight to a history tab.
  const ids = overview.advisors.map((a) => new mongoose.Types.ObjectId(a.advisorId));
  const [fbCounts, meetingCounts] = await Promise.all([
    AdvisorFeedback.aggregate([
      { $match: { advisor: { $in: ids } } },
      { $group: { _id: '$advisor',
        reports: { $sum: { $cond: [{ $eq: ['$kind', 'PROBLEM'] }, 1, 0] } },
        feedback: { $sum: { $cond: [{ $eq: ['$kind', 'PROBLEM'] }, 0, 1] } } } },
    ]),
    CoordinatorMeeting.aggregate([
      { $match: { advisor: { $in: ids } } },
      { $group: { _id: '$advisor', meetings: { $sum: 1 } } },
    ]),
  ]);
  const fbBy = new Map(fbCounts.map((x) => [String(x._id), x]));
  const mBy = new Map(meetingCounts.map((x) => [String(x._id), x]));
  overview.advisors = overview.advisors.map((a) => {
    const fb = fbBy.get(a.advisorId) || {};
    const m = mBy.get(a.advisorId) || {};
    return { ...a, history: { reports: fb.reports || 0, feedback: fb.feedback || 0, meetings: m.meetings || 0 } };
  });

  // Trend across terms: each term's overall average for every advisor and for all advisors
  const ratedTerms = await AdvisorRating.distinct('term');
  const trend = [];
  for (const t of terms.filter((x) => ratedTerms.includes(x.name))) {
    const all = await AdvisorRating.find({ term: t.name }).lean();
    const byAdvisor = new Map();
    for (const r of all) {
      const key = String(r.advisor);
      if (!byAdvisor.has(key)) byAdvisor.set(key, []);
      byAdvisor.get(key).push(r);
    }
    const advisorsAvg = {};
    const counted = [];
    for (const [key, list] of byAdvisor) {
      const avg = ratingAverages(list);
      if (avg.enough) {
        advisorsAvg[key] = avg.overall;
        counted.push(avg.rawOverall);
      }
    }
    trend.push({ term: t.name, allAdvisor: round1(mean(counted)), advisors: advisorsAvg });
  }

  // Comments, anonymous: no student is ever returned with a rating
  const commentQuery = { comment: { $nin: [null, ''] } };
  if (term) commentQuery.term = term.name;
  if (advisorId) commentQuery.advisor = advisorId;
  const comments = await AdvisorRating.find(commentQuery).sort({ createdAt: -1 }).select('advisor comment createdAt term').lean();
  const names = new Map(overview.advisors.map((a) => [a.advisorId, a.name]));
  const allNames = new Map((await Advisor.find({}).populate('user', 'fullName').lean()).map((a) => [String(a._id), a.user?.fullName || 'Advisor']));

  return {
    ...overview,
    terms: terms.map((t) => ({ id: String(t._id), name: t.name, status: t.status })),
    trend,
    comments: comments.map((c) => ({
      id: String(c._id),
      advisorId: String(c.advisor),
      advisorName: names.get(String(c.advisor)) || allNames.get(String(c.advisor)) || 'Advisor',
      term: c.term,
      comment: c.comment,
      createdAt: c.createdAt,
    })),
  };
}

// ---- Req. 153 / 154: the student's side ----

async function studentByUser(userId) {
  const student = await Student.findOne({ user: userId }).populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } });
  if (!student) throw httpError('Student profile not found', 404);
  if (student.studentType !== 'ADVISING') throw httpError('Only advising students can give advisor feedback', 403);
  return student;
}

function ratingWindow(term, now = new Date()) {
  if (!term) return { open: false, reason: 'There is no active academic term.' };
  if (term.advisingDeadline && new Date(term.advisingDeadline) <= now) {
    return { open: false, reason: `Ratings for ${term.name} closed at the advising deadline.` };
  }
  return { open: true, reason: null };
}

async function myFeedback(userId) {
  const student = await studentByUser(userId);
  const term = await activeTerm();
  const [rating, feedback] = await Promise.all([
    term ? AdvisorRating.findOne({ student: student._id, term: term.name }).select('createdAt').lean() : null,
    AdvisorFeedback.find({ student: student._id }).sort({ createdAt: -1 }).select('kind category description createdAt term').lean(),
  ]);
  const window = ratingWindow(term);
  return {
    advisor: student.advisor ? { id: String(student.advisor._id), name: student.advisor.user?.fullName || 'Your advisor' } : null,
    term: term ? { name: term.name, advisingDeadline: term.advisingDeadline } : null,
    rating: { open: window.open && Boolean(student.advisor), closedReason: window.reason, submittedAt: rating?.createdAt || null },
    feedback: feedback.map((f) => ({ id: String(f._id), kind: f.kind, category: f.category, description: f.description, createdAt: f.createdAt, term: f.term })),
  };
}

async function submitRating(userId, body = {}) {
  const student = await studentByUser(userId);
  if (!student.advisor) throw httpError('You do not have an assigned advisor yet.', 400);
  const term = await activeTerm();
  const window = ratingWindow(term);
  if (!window.open) throw httpError(window.reason, 400);

  const scores = {};
  for (const key of CRITERIA) {
    const v = Number(body[key]);
    if (!Number.isInteger(v) || v < 1 || v > 5) throw httpError(`Rate ${key} from 1 to 5.`, 400);
    scores[key] = v;
  }
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  if (comment.length > 1000) throw httpError('The comment can be at most 1000 characters.', 400);

  try {
    const rating = await AdvisorRating.create({ student: student._id, advisor: student.advisor._id, term: term.name, ...scores, comment });
    return { id: String(rating._id), term: term.name, submittedAt: rating.createdAt };
  } catch (err) {
    if (err.code === 11000) throw httpError(`You already rated your advisor for ${term.name}. A rating cannot be changed.`, 409);
    throw err;
  }
}

async function submitFeedback(userId, body = {}) {
  const student = await studentByUser(userId);
  if (!student.advisor) throw httpError('You do not have an assigned advisor yet.', 400);
  const kind = String(body.kind || '').toUpperCase();
  if (!AdvisorFeedback.FEEDBACK_KINDS.includes(kind)) throw httpError('Choose positive feedback or report a problem.', 400);
  let category = null;
  if (kind === 'PROBLEM') {
    category = String(body.category || '').toUpperCase();
    if (!AdvisorFeedback.PROBLEM_CATEGORIES.includes(category)) throw httpError('Choose a problem category.', 400);
  }
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description) throw httpError('Write a description.', 400);
  if (description.length > 2000) throw httpError('The description can be at most 2000 characters.', 400);

  const term = await activeTerm();
  const feedback = await AdvisorFeedback.create({ student: student._id, advisor: student.advisor._id, term: term?.name || null, kind, category, description });
  await notificationService.notifyCoordinators({
    type: 'ADVISOR_FEEDBACK',
    title: kind === 'PROBLEM' ? 'New problem report about an advisor' : 'New positive feedback about an advisor',
    message: `${student.advisor.user?.fullName || 'An advisor'} received ${kind === 'PROBLEM' ? 'a problem report' : 'positive feedback'}.`,
    relatedEntity: { kind: 'AdvisorFeedback', id: feedback._id },
    metadata: { event: 'SUBMITTED', feedbackKind: kind },
  });
  return { id: String(feedback._id), kind, category, description, createdAt: feedback.createdAt };
}

// ---- Req. 155: the Coordinator's feedback list ----

async function listFeedback({ advisorId, kind, reviewed, termName } = {}) {
  const query = {};
  if (advisorId) query.advisor = advisorId;
  if (kind) query.kind = String(kind).toUpperCase();
  if (reviewed === 'true' || reviewed === true) query.reviewed = true;
  if (reviewed === 'false' || reviewed === false) query.reviewed = false;
  if (termName) query.term = termName;
  const rows = await AdvisorFeedback.find(query).sort({ createdAt: -1 })
    .populate({ path: 'student', select: 'studentId user', populate: { path: 'user', select: 'fullName email' } })
    .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } })
    .lean();
  const meetings = await CoordinatorMeeting.find({ feedback: { $in: rows.map((r) => r._id) } }).select('feedback participantRole status scheduledAt').lean();
  return rows.map((r) => ({
    id: String(r._id),
    kind: r.kind,
    category: r.category,
    description: r.description,
    term: r.term,
    createdAt: r.createdAt,
    reviewed: r.reviewed,
    reviewedAt: r.reviewedAt,
    flagged: r.flagged,
    student: r.student ? { id: String(r.student._id), studentId: r.student.studentId, name: r.student.user?.fullName || '' } : null,
    advisor: r.advisor ? { id: String(r.advisor._id), name: r.advisor.user?.fullName || '' } : null,
    meetings: meetings.filter((m) => String(m.feedback) === String(r._id)).map((m) => ({ id: String(m._id), participantRole: m.participantRole, status: m.status, scheduledAt: m.scheduledAt })),
  }));
}

async function setFeedbackReviewed(id, reviewed = true) {
  const feedback = await AdvisorFeedback.findById(id);
  if (!feedback) throw httpError('Feedback not found', 404);
  feedback.reviewed = Boolean(reviewed);
  feedback.reviewedAt = feedback.reviewed ? new Date() : null;
  await feedback.save();
  return { id: String(feedback._id), reviewed: feedback.reviewed, reviewedAt: feedback.reviewedAt };
}

async function setFeedbackFlagged(id, flagged = true) {
  const feedback = await AdvisorFeedback.findById(id);
  if (!feedback) throw httpError('Feedback not found', 404);
  feedback.flagged = Boolean(flagged);
  await feedback.save();
  return { id: String(feedback._id), flagged: feedback.flagged };
}

// ---- Req. 155 / 156: meetings ----

const MODES = ['IN_PERSON', 'ONLINE'];

function meetingWhen(meeting) {
  return new Date(meeting.scheduledAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' });
}

async function notifyParticipant(meeting, title, message, event) {
  await notificationService.notify({
    userId: meeting.participantUser,
    type: 'COORDINATOR_MEETING',
    title,
    message,
    relatedEntity: { kind: 'CoordinatorMeeting', id: meeting._id },
    metadata: { event },
  });
}

async function scheduleMeeting(coordinatorUserId, body = {}) {
  const role = String(body.participantRole || '').toUpperCase();
  if (!['ADVISOR', 'STUDENT'].includes(role)) throw httpError('Choose to meet the advisor or the student.', 400);
  const mode = String(body.mode || '').toUpperCase();
  if (!MODES.includes(mode)) throw httpError('Choose in person or online.', 400);
  const scheduledAt = new Date(body.scheduledAt);
  if (Number.isNaN(scheduledAt.getTime())) throw httpError('Choose a date and time.', 400);
  if (scheduledAt <= new Date()) throw httpError('The meeting must be in the future.', 400);
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  let feedback = null;
  let advisorId = body.advisorId || null;
  if (body.feedbackId) {
    feedback = await AdvisorFeedback.findById(body.feedbackId).lean();
    if (!feedback) throw httpError('Feedback not found', 404);
    advisorId = String(feedback.advisor);
  }
  if (!advisorId) throw httpError('Choose the advisor the meeting is about.', 400);
  const advisor = await Advisor.findById(advisorId).lean();
  if (!advisor) throw httpError('Advisor not found', 404);

  let participantUser = advisor.user;
  let student = null;
  if (role === 'STUDENT') {
    // Only the student who gave the feedback can be met, and never together with the advisor
    if (!feedback) throw httpError('A meeting with a student must come from their feedback.', 400);
    student = await Student.findById(feedback.student).select('user').lean();
    if (!student) throw httpError('Student not found', 404);
    participantUser = student.user;
  }

  const term = await activeTerm();
  // Req. 160: keep the advisor's current flag reasons and values to compare after the meeting
  let flagsAtMeeting = [];
  if (role === 'ADVISOR' && term) {
    const overview = await termOverview(term);
    const row = overview.advisors.find((a) => a.advisorId === String(advisor._id));
    flagsAtMeeting = (row?.flags || []).map((f) => ({ code: f.code, value: f.value }));
  }

  const meeting = await CoordinatorMeeting.create({
    participantRole: role,
    participantUser,
    advisor: advisor._id,
    student: student?._id || null,
    feedback: feedback?._id || null,
    term: term?.name || null,
    scheduledAt,
    mode,
    notes,
    createdBy: coordinatorUserId,
    flagsAtMeeting,
  });
  // Online: a Google Meet link from the Coordinator's connected Google Calendar, the same way as office hour meetings
  // (calendarService.openCalendar / saveEvent). The meeting is kept even if there is no link; linkWarning says why.
  let linkWarning = null;
  if (mode === 'ONLINE') {
    try {
      linkWarning = await addMeetLink(meeting, coordinatorUserId, notes);
    } catch (err) {
      linkWarning = `Scheduled without a Google Meet link: ${err.message}`;
    }
  }
  if (feedback && !feedback.reviewed) await setFeedbackReviewed(feedback._id, true);
  const where = mode === 'ONLINE' ? (meeting.meetingLink ? `online, Google Meet: ${meeting.meetingLink}` : 'online') : 'in person';
  await notifyParticipant(meeting, 'Meeting with the Coordinator', `The Coordinator scheduled a meeting with you on ${meetingWhen(meeting)} (${where}). Accept it or propose another time.`, 'SCHEDULED');
  return { ...meeting.toObject(), linkWarning };
}

const MEETING_MINUTES = 60;

// The Google Calendar event body for a Coordinator meeting (same shape as the office hour meeting events).
function meetEventBody(meeting, participant, notes) {
  const start = new Date(meeting.scheduledAt);
  const end = new Date(start.getTime() + MEETING_MINUTES * 60 * 1000);
  const tz = calendarService.getCalendarTimezone();
  return {
    summary: `Meeting with ${participant?.fullName || 'the participant'}`,
    description: [notes, 'Created by the GUC University Advising System.'].filter(Boolean).join('\n'),
    start: { dateTime: start.toISOString(), timeZone: tz },
    end: { dateTime: end.toISOString(), timeZone: tz },
  };
}

// Creates the event in the Coordinator's calendar with a Meet link and the participant as a guest, so they can join.
// Returns null when the link was made, or the reason there is none.
async function addMeetLink(meeting, coordinatorUserId, notes) {
  const calendar = await calendarService.openCalendar(coordinatorUserId);
  if (!calendar) return 'Scheduled without a Google Meet link: connect your Google Calendar on the Calendar page first.';
  const participant = await User.findById(meeting.participantUser).select('fullName email').lean();
  const body = {
    ...meetEventBody(meeting, participant, notes),
    attendees: participant?.email ? [{ email: participant.email }] : [],
    conferenceData: { createRequest: { requestId: `advisor-meeting-${meeting._id}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
  };
  const saved = await calendarService.saveEvent(calendar, null, body);
  const link = saved.hangoutLink || saved.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri;
  meeting.googleEventId = saved.id;
  if (link) meeting.meetingLink = link;
  await meeting.save();
  return link ? null : 'Scheduled without a Google Meet link: Google did not return one.';
}

// Upcoming online meetings scheduled before the Coordinator connected Google have no Meet link.
// This adds one to each (and tells the participant), whenever the Coordinator opens the meetings or an advisor's history.
// A meeting Google refused is not retried for ten minutes, so a broken connection does not slow every page.
const RETRY_MS = 10 * 60 * 1000;
const lastLinkTry = new Map();
async function backfillMeetLinks(coordinatorUserId, now = new Date()) {
  if (!coordinatorUserId) return 0;
  const waiting = await CoordinatorMeeting.find({
    mode: 'ONLINE', status: { $ne: 'COMPLETED' }, scheduledAt: { $gt: now },
    $or: [{ meetingLink: null }, { meetingLink: '' }, { meetingLink: { $exists: false } }],
  });
  const due = waiting.filter((m) => now.getTime() - (lastLinkTry.get(String(m._id)) || 0) >= RETRY_MS);
  if (!due.length) return 0;
  let calendar = null;
  try { calendar = await calendarService.openCalendar(coordinatorUserId); } catch { calendar = null; }
  if (!calendar) return 0;
  let added = 0;
  for (const meeting of due) {
    lastLinkTry.set(String(meeting._id), now.getTime());
    try {
      const warning = await addMeetLink(meeting, coordinatorUserId, meeting.notes);
      if (warning) continue;
      added += 1;
      await notifyParticipant(meeting, 'Google Meet link added', `Your meeting with the Coordinator on ${meetingWhen(meeting)} now has a Google Meet link: ${meeting.meetingLink}`, 'LINK_ADDED');
    } catch { /* Google refused this one; it is tried again later. */ }
  }
  return added;
}

function meetingView(m, { forCoordinator = false } = {}) {
  const view = {
    id: String(m._id),
    participantRole: m.participantRole,
    scheduledAt: m.scheduledAt,
    mode: m.mode,
    notes: m.notes,
    meetingLink: m.meetingLink || null,
    status: m.status,
    proposedAt: m.proposedAt,
    outcome: m.outcome,
    completedAt: m.completedAt,
    term: m.term,
  };
  if (forCoordinator) {
    view.advisor = m.advisor?.user ? { id: String(m.advisor._id), name: m.advisor.user.fullName } : { id: String(m.advisor) };
    view.participant = m.participantUser?.fullName ? { name: m.participantUser.fullName, email: m.participantUser.email } : null;
    view.feedbackId = m.feedback ? String(m.feedback) : null;
    view.improvement = (m.improvement || []).map((i) => ({ code: i.code, label: FLAG_LABELS[i.code], before: i.before, after: i.after, result: i.result }));
  }
  return view;
}

async function myMeetings(userId) {
  const rows = await CoordinatorMeeting.find({ participantUser: userId }).sort({ scheduledAt: -1 }).lean();
  return rows.map((m) => meetingView(m));
}

async function listMeetings({ advisorId, status, coordinatorUserId } = {}) {
  await backfillMeetLinks(coordinatorUserId);
  const query = {};
  if (advisorId) query.advisor = advisorId;
  if (status) query.status = String(status).toUpperCase();
  const rows = await CoordinatorMeeting.find(query).sort({ scheduledAt: -1 })
    .populate('participantUser', 'fullName email')
    .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } })
    .lean();
  return rows.map((m) => meetingView(m, { forCoordinator: true }));
}

async function participantMeeting(userId, id) {
  const meeting = await CoordinatorMeeting.findById(id);
  if (!meeting || String(meeting.participantUser) !== String(userId)) throw httpError('Meeting not found', 404);
  return meeting;
}

async function acceptMeeting(userId, id) {
  const meeting = await participantMeeting(userId, id);
  if (meeting.status !== 'PENDING') throw httpError('Only a meeting waiting for your answer can be accepted.', 400);
  meeting.status = 'CONFIRMED';
  await meeting.save();
  await notificationService.notifyCoordinators({
    type: 'COORDINATOR_MEETING',
    title: 'Meeting accepted',
    message: `Your meeting on ${meetingWhen(meeting)} was accepted.`,
    relatedEntity: { kind: 'CoordinatorMeeting', id: meeting._id },
    metadata: { event: 'ACCEPTED' },
  });
  return meetingView(meeting.toObject());
}

async function proposeTime(userId, id, body = {}) {
  const meeting = await participantMeeting(userId, id);
  if (meeting.status !== 'PENDING') throw httpError('You can propose another time only while the meeting waits for your answer.', 400);
  const proposedAt = new Date(body.proposedAt);
  if (Number.isNaN(proposedAt.getTime())) throw httpError('Choose a date and time.', 400);
  if (proposedAt <= new Date()) throw httpError('The proposed time must be in the future.', 400);
  meeting.status = 'TIME_PROPOSED';
  meeting.proposedAt = proposedAt;
  await meeting.save();
  await notificationService.notifyCoordinators({
    type: 'COORDINATOR_MEETING',
    title: 'Another meeting time proposed',
    message: `A new time was proposed for the meeting on ${meetingWhen(meeting)}. Confirm or reject it.`,
    relatedEntity: { kind: 'CoordinatorMeeting', id: meeting._id },
    metadata: { event: 'TIME_PROPOSED' },
  });
  return meetingView(meeting.toObject());
}

async function answerProposal(id, confirm) {
  const meeting = await CoordinatorMeeting.findById(id);
  if (!meeting) throw httpError('Meeting not found', 404);
  if (meeting.status !== 'TIME_PROPOSED') throw httpError('This meeting has no proposed time to answer.', 400);
  if (confirm) {
    meeting.scheduledAt = meeting.proposedAt;
    meeting.status = 'CONFIRMED';
  } else {
    // The original time stands and waits for the participant's answer again
    meeting.status = 'PENDING';
  }
  meeting.proposedAt = null;
  await meeting.save();
  // Move the Google Meet event to the confirmed time (same link). Best effort: the confirmation stands either way.
  if (confirm && meeting.googleEventId) {
    try {
      const calendar = await calendarService.openCalendar(meeting.createdBy);
      if (calendar) {
        const { start, end } = meetEventBody(meeting, null, '');
        await calendarService.saveEvent(calendar, meeting.googleEventId, { start, end });
      }
    } catch (err) {
      console.error('[advisor-feedback] Meet event could not be moved:', err.message);
    }
  }
  await notifyParticipant(
    meeting,
    confirm ? 'New meeting time confirmed' : 'Proposed meeting time rejected',
    confirm
      ? `The Coordinator confirmed your proposed time: ${meetingWhen(meeting)}.`
      : `The Coordinator kept the original time, ${meetingWhen(meeting)}. Accept it or propose another time.`,
    confirm ? 'TIME_CONFIRMED' : 'TIME_REJECTED'
  );
  return meetingView(meeting.toObject());
}

async function recordOutcome(id, body = {}) {
  const meeting = await CoordinatorMeeting.findById(id);
  if (!meeting) throw httpError('Meeting not found', 404);
  if (meeting.status !== 'CONFIRMED') throw httpError('Only a confirmed meeting can have an outcome.', 400);
  if (new Date(meeting.scheduledAt) > new Date()) throw httpError('Record the outcome after the meeting has taken place.', 400);
  const outcome = typeof body.outcome === 'string' ? body.outcome.trim() : '';
  if (!outcome) throw httpError('Write the outcome.', 400);
  meeting.outcome = outcome;
  meeting.status = 'COMPLETED';
  meeting.completedAt = new Date();
  await meeting.save();
  await notifyParticipant(meeting, 'Meeting outcome recorded', 'The Coordinator recorded the outcome of your meeting.', 'COMPLETED');
  return meetingView(meeting.toObject());
}

// ---- Req. 160: improvement after a meeting, and the advisor history ----

function compare(code, before, after) {
  const lowerBetter = Boolean(LOWER_IS_BETTER[code]);
  if (before === null || after === null) return null;
  if (round1(before) === round1(after)) return 'NO_CHANGE';
  const better = lowerBetter ? after < before : after > before;
  return better ? 'IMPROVED' : 'WORSE';
}

/**
 * The improvement check for one completed meeting. Ratings are compared once the next term has enough ratings;
 * other measures at the end of the meeting's term. Returns one entry per flag reason, or `pending: true` per
 * reason not ready yet.
 */
async function improvementFor(meeting, terms, now = new Date()) {
  if (!meeting.flagsAtMeeting?.length) return [];
  const idx = terms.findIndex((t) => t.name === meeting.term);
  const term = idx >= 0 ? terms[idx] : null;
  const next = idx >= 0 ? terms[idx + 1] : null;
  const cache = new Map();
  const overviewOf = async (t) => {
    if (!cache.has(t.name)) cache.set(t.name, await termOverview(t));
    return cache.get(t.name).advisors.find((a) => a.advisorId === String(meeting.advisor));
  };

  const entries = [];
  for (const flag of meeting.flagsAtMeeting) {
    let after = null;
    let ready = false;
    if (RATING_FLAG(flag.code)) {
      if (next && new Date(next.termStart) <= now) {
        const row = await overviewOf(next);
        if (row?.ratings.enough) {
          ready = true;
          after = flag.code === 'LOW_OVERALL' ? row.ratings.overall : row.ratings.criteria[flag.code.slice(4).toLowerCase()];
        }
      }
    } else if (term && new Date(term.termEnd) <= now) {
      const row = await overviewOf(term);
      ready = Boolean(row);
      after = flag.code === 'SLOW_SCHEDULES' ? row?.measures.avgDaysToReview ?? null : row?.unreviewedProblems ?? null;
    }
    const result = ready ? compare(flag.code, flag.value, after) : null;
    entries.push({ code: flag.code, label: FLAG_LABELS[flag.code], before: flag.value, after: ready ? after : null, result, pending: !result });
  }
  return entries;
}

/** Stores finished improvement checks and notifies the Coordinators once per meeting (Req. 160). */
async function evaluateImprovements(now = new Date()) {
  const terms = await listTerms();
  const meetings = await CoordinatorMeeting.find({ status: 'COMPLETED', participantRole: 'ADVISOR', improvementNotifiedAt: null, 'flagsAtMeeting.0': { $exists: true } })
    .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } });
  let notified = 0;
  for (const meeting of meetings) {
    const plain = meeting.toObject();
    plain.advisor = meeting.advisor?._id || meeting.advisor;
    const entries = await improvementFor(plain, terms, now);
    if (!entries.length || entries.some((e) => e.pending)) continue;
    meeting.improvement = entries.map(({ code, before, after, result }) => ({ code, before, after, result }));
    meeting.improvementNotifiedAt = now;
    await meeting.save();
    const summary = entries.map((e) => `${e.label}: ${e.result === 'IMPROVED' ? 'Improved' : e.result === 'WORSE' ? 'Worse' : 'No change'}`).join('; ');
    await notificationService.notifyCoordinators({
      type: 'ADVISOR_FEEDBACK',
      title: 'Advisor improvement result',
      message: `${meeting.advisor?.user?.fullName || 'An advisor'} after your meeting: ${summary}.`,
      relatedEntity: { kind: 'CoordinatorMeeting', id: meeting._id },
      metadata: { event: 'IMPROVEMENT_RESULT', advisorId: String(plain.advisor) },
    });
    notified += 1;
  }
  return notified;
}

async function advisorHistory(advisorId, now = new Date(), coordinatorUserId = null) {
  await backfillMeetLinks(coordinatorUserId, now);
  const advisor = await Advisor.findById(advisorId).populate('user', 'fullName email').lean();
  if (!advisor) throw httpError('Advisor not found', 404);
  await evaluateImprovements(now);

  const terms = await listTerms();
  const events = [];

  // Flags per term, worked out from that term's numbers
  for (const t of terms.filter((x) => new Date(x.termStart) <= now)) {
    const row = (await termOverview(t)).advisors.find((a) => a.advisorId === String(advisorId));
    if (row?.flags.length) {
      const date = new Date(t.termEnd) < now ? t.termEnd : now;
      events.push({ type: 'FLAG', date, term: t.name, reasons: row.flags });
    }
  }

  const feedback = await AdvisorFeedback.find({ advisor: advisorId })
    .populate({ path: 'student', select: 'studentId user', populate: { path: 'user', select: 'fullName' } }).lean();
  for (const f of feedback) {
    events.push({
      type: 'FEEDBACK',
      date: f.createdAt,
      term: f.term,
      id: String(f._id),
      kind: f.kind,
      category: f.category,
      description: f.description,
      reviewed: f.reviewed,
      flagged: f.flagged,
      student: f.student ? { name: f.student.user?.fullName || '', studentId: f.student.studentId } : null,
    });
  }

  const meetings = await CoordinatorMeeting.find({ advisor: advisorId }).populate('participantUser', 'fullName').lean();
  for (const m of meetings) {
    events.push({
      type: 'MEETING',
      date: m.scheduledAt,
      term: m.term,
      ...meetingView(m, { forCoordinator: true }),
      participant: m.participantUser ? { name: m.participantUser.fullName } : null,
      improvement: m.participantRole === 'ADVISOR' ? await improvementFor(m, terms, now) : [],
    });
  }

  events.sort((a, b) => new Date(b.date) - new Date(a.date));
  return { advisor: { id: String(advisor._id), name: advisor.user?.fullName || 'Advisor', email: advisor.user?.email || '' }, events };
}

module.exports = {
  CRITERIA,
  MIN_RATINGS,
  FLAG_LABELS,
  ratingAverages,
  flagsFor,
  compare,
  termOverview,
  dashboard,
  myFeedback,
  submitRating,
  submitFeedback,
  listFeedback,
  setFeedbackReviewed,
  setFeedbackFlagged,
  scheduleMeeting,
  myMeetings,
  listMeetings,
  acceptMeeting,
  proposeTime,
  answerProposal,
  recordOutcome,
  improvementFor,
  evaluateImprovements,
  advisorHistory,
  backfillMeetLinks,
};
