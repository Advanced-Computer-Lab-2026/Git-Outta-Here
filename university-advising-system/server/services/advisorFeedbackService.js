const mongoose = require('mongoose');
// Requirements: 158-165 — advisor ratings and problem reports, Coordinator meetings,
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
  MANY_REPORTS: '2 or more problem reports in the term',
  MANY_SLOT_CHANGES: 'Many slot change requests',
  MANY_REOPENED: 'Many schedules reopened',
};
// For each flag, whether a lower value is the better one (Req. 160 compares before and after a meeting)
const LOWER_IS_BETTER = { SLOW_SCHEDULES: true, MANY_REPORTS: true, MANY_SLOT_CHANGES: true, MANY_REOPENED: true };
// Req. 163 measures that flag an advisor at 1.5 times the all-advisor average (the measure each flag compares)
const MEASURE_FLAGS = { SLOW_SCHEDULES: 'avgDaysToReview', MANY_SLOT_CHANGES: 'slotChangesPerStudent', MANY_REOPENED: 'reopenedPerStudent' };
const ABOVE_AVERAGE = 1.5;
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

// The active term, else the latest; from a list already loaded when there is one (saves a database round trip)
function activeOf(terms) {
  const sorted = [...terms].sort((a, b) => new Date(b.termStart) - new Date(a.termStart));
  return sorted.find((t) => t.status === 'ACTIVE') || sorted[0] || null;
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
    const reopenedCount = reopened.filter((r) => studentAdvisor.get(String(r.studentId)) === key).length;
    result.set(key, {
      assignedStudents: mine.length,
      avgDaysToReview: round1(mean(days)),
      schedulesSent: days.length,
      slotChangesPerStudent: mine.length ? round1(changes / mine.length) : null,
      reopened: reopenedCount,
      // Per student, so an advisor with more students is not flagged only for having more
      reopenedPerStudent: mine.length ? round1(reopenedCount / mine.length) : null,
    });
  }
  return result;
}

// ---- Req. 159: flags ----

// allAdvisor: the all-advisor average of each measure in MEASURE_FLAGS
function flagsFor(row, allAdvisor) {
  const flags = [];
  if (row.ratings.enough) {
    if (row.ratings.overall !== null && row.ratings.overall < 3) flags.push({ code: 'LOW_OVERALL', value: row.ratings.overall });
    for (const key of CRITERIA) {
      const v = row.ratings.criteria[key];
      if (v !== null && v < 2.5) flags.push({ code: `LOW_${key.toUpperCase()}`, value: v });
    }
  }
  for (const [code, key] of Object.entries(MEASURE_FLAGS)) {
    const value = row.measures[key];
    const average = allAdvisor[key];
    // Rounded to one decimal like the values shown, so exactly 1.5 times counts (0.4 x 1.5 is 0.6000000000000001)
    if (value !== null && value !== undefined && average && value >= round1(ABOVE_AVERAGE * average)) flags.push({ code, value });
  }
  // Reviewing a report is the Coordinator's job, so the flag counts every report students made about the advisor that
  // term, reviewed or not
  if (row.problemReports >= 2) flags.push({ code: 'MANY_REPORTS', value: row.problemReports });
  return flags.map((f) => ({ ...f, label: FLAG_LABELS[f.code] }));
}

/**
 * Everything the dashboard shows for one term: each active advisor's ratings, measures and flags, plus the
 * all-advisor averages. Flags are worked out from the numbers each time, so they clear on their own.
 */
const activeAdvisors = () => Advisor.find({ status: 'ACTIVE' }).populate('user', 'fullName email status').lean();

// `advisors`: the active advisors when the caller already loaded them (one list shared by several terms)
async function termOverview(term, advisors = null) {
  advisors = advisors || await activeAdvisors();
  const ids = advisors.map((a) => a._id);
  const [ratings, measures, reports] = await Promise.all([
    term ? AdvisorRating.find({ term: term.name, advisor: { $in: ids } }).lean() : [],
    advisorMeasures(ids, term),
    AdvisorFeedback.aggregate([
      { $match: { kind: 'PROBLEM', advisor: { $in: ids }, ...(term ? { term: term.name } : {}) } },
      { $group: { _id: '$advisor', count: { $sum: 1 } } },
    ]),
  ]);
  const reportsBy = new Map(reports.map((u) => [String(u._id), u.count]));

  const rows = advisors.map((a) => ({
    advisorId: String(a._id),
    name: a.user?.fullName || 'Advisor',
    email: a.user?.email || '',
    ratings: ratingAverages(ratings.filter((r) => String(r.advisor) === String(a._id))),
    measures: measures.get(String(a._id)),
    problemReports: reportsBy.get(String(a._id)) || 0,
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
    slotChangesPerStudent: round1(mean(rows.map((r) => r.measures.slotChangesPerStudent))),
    reopenedPerStudent: round1(mean(rows.map((r) => r.measures.reopenedPerStudent))),
  };

  for (const row of rows) {
    row.flags = flagsFor(row, allAdvisor);
    delete row.ratings.rawCriteria;
    delete row.ratings.rawOverall;
  }
  return { term: term ? { id: String(term._id), name: term.name, termStart: term.termStart, termEnd: term.termEnd } : null, advisors: rows, allAdvisor };
}

// ---- Req. 157: dashboard ----

async function dashboard({ termName, advisorId } = {}) {
  const terms = await listTerms();
  const term = termName ? terms.find((t) => t.name === termName) : activeOf(terms);
  if (termName && !term) throw httpError('Academic term not found', 404);

  // Comments, anonymous: no student is ever returned with a rating
  const commentQuery = { comment: { $nin: [null, ''] } };
  if (term) commentQuery.term = term.name;
  if (advisorId) commentQuery.advisor = advisorId;

  // Independent reads run at the same time: each one is a round trip to the database.
  const [overview, fbCounts, meetingCounts, allRatings, comments, allAdvisors] = await Promise.all([
    termOverview(term),
    AdvisorFeedback.aggregate([{ $match: { kind: 'PROBLEM' } }, { $group: { _id: '$advisor', reports: { $sum: 1 } } }]),
    CoordinatorMeeting.aggregate([{ $group: { _id: '$advisor', meetings: { $sum: 1 } } }]),
    AdvisorRating.find({}).select('advisor term responsiveness helpfulness clarity attitude').lean(),
    AdvisorRating.find(commentQuery).sort({ createdAt: -1 }).select('advisor comment createdAt term').lean(),
    Advisor.find({}).populate('user', 'fullName').lean(),
  ]);
  if (advisorId) overview.advisors = overview.advisors.filter((a) => a.advisorId === String(advisorId));

  // Advisor history list (req. 165): all-time counts per advisor, so the list can link straight to a history tab.
  const fbBy = new Map(fbCounts.map((x) => [String(x._id), x]));
  const mBy = new Map(meetingCounts.map((x) => [String(x._id), x]));
  overview.advisors = overview.advisors.map((a) => {
    const fb = fbBy.get(a.advisorId) || {};
    const m = mBy.get(a.advisorId) || {};
    return { ...a, history: { reports: fb.reports || 0, meetings: m.meetings || 0 } };
  });

  // Trend across terms: each term's overall average for every advisor and for all advisors
  const byTerm = new Map();
  for (const r of allRatings) {
    if (!byTerm.has(r.term)) byTerm.set(r.term, new Map());
    const byAdvisor = byTerm.get(r.term);
    const key = String(r.advisor);
    if (!byAdvisor.has(key)) byAdvisor.set(key, []);
    byAdvisor.get(key).push(r);
  }
  const trend = [];
  for (const t of terms.filter((x) => byTerm.has(x.name))) {
    const advisorsAvg = {};
    const counted = [];
    for (const [key, list] of byTerm.get(t.name)) {
      const avg = ratingAverages(list);
      if (avg.enough) {
        advisorsAvg[key] = avg.overall;
        counted.push(avg.rawOverall);
      }
    }
    trend.push({ term: t.name, allAdvisor: round1(mean(counted)), advisors: advisorsAvg });
  }

  const names = new Map(overview.advisors.map((a) => [a.advisorId, a.name]));
  const allNames = new Map(allAdvisors.map((a) => [String(a._id), a.user?.fullName || 'Advisor']));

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

// ---- Req. 158 / 159: the student's side ----

async function studentByUser(userId) {
  const student = await Student.findOne({ user: userId }).populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } });
  if (!student) throw httpError('Student profile not found', 404);
  if (student.studentType !== 'ADVISING') throw httpError('Only advising students can rate or report their advisor', 403);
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
  const [student, term] = await Promise.all([studentByUser(userId), activeTerm()]);
  const [rating, reports] = await Promise.all([
    term ? AdvisorRating.findOne({ student: student._id, term: term.name }).select('createdAt').lean() : null,
    AdvisorFeedback.find({ student: student._id, kind: 'PROBLEM' }).sort({ createdAt: -1 }).select('category description createdAt term').lean(),
  ]);
  const window = ratingWindow(term);
  return {
    advisor: student.advisor ? { id: String(student.advisor._id), name: student.advisor.user?.fullName || 'Your advisor' } : null,
    term: term ? { name: term.name, advisingDeadline: term.advisingDeadline } : null,
    rating: { open: window.open && Boolean(student.advisor), closedReason: window.reason, submittedAt: rating?.createdAt || null },
    reports: reports.map((f) => ({ id: String(f._id), category: f.category, description: f.description, createdAt: f.createdAt, term: f.term })),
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

async function submitReport(userId, body = {}) {
  const student = await studentByUser(userId);
  if (!student.advisor) throw httpError('You do not have an assigned advisor yet.', 400);
  const category = String(body.category || '').toUpperCase();
  if (!AdvisorFeedback.PROBLEM_CATEGORIES.includes(category)) throw httpError('Choose a problem category.', 400);
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description) throw httpError('Write a description.', 400);
  if (description.length > 2000) throw httpError('The description can be at most 2000 characters.', 400);

  const term = await activeTerm();
  const report = await AdvisorFeedback.create({ student: student._id, advisor: student.advisor._id, term: term?.name || null, kind: 'PROBLEM', category, description });
  await notificationService.notifyCoordinators({
    type: 'ADVISOR_FEEDBACK',
    title: 'New problem report about an advisor',
    message: `${student.advisor.user?.fullName || 'An advisor'} received a problem report.`,
    relatedEntity: { kind: 'AdvisorFeedback', id: report._id },
    metadata: { event: 'SUBMITTED' },
  });
  return { id: String(report._id), category, description, createdAt: report.createdAt };
}

// ---- Req. 160: the Coordinator's report list ----

async function listReports({ advisorId, reviewed, termName } = {}) {
  const query = { kind: 'PROBLEM' };
  if (advisorId) query.advisor = advisorId;
  if (reviewed === 'true' || reviewed === true) query.reviewed = true;
  if (reviewed === 'false' || reviewed === false) query.reviewed = false;
  if (termName) query.term = termName;
  const rows = await AdvisorFeedback.find(query).sort({ createdAt: -1 })
    .populate({ path: 'student', select: 'studentId user', populate: { path: 'user', select: 'fullName email' } })
    .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } })
    .lean();
  const meetings = await CoordinatorMeeting.find({ feedback: { $in: rows.map((r) => r._id) } }).select('feedback participantRole status scheduledAt createdAt').lean();
  return rows.map((r) => ({
    id: String(r._id),
    category: r.category,
    description: r.description,
    term: r.term,
    createdAt: r.createdAt,
    reviewed: r.reviewed,
    reviewedAt: r.reviewedAt,
    student: r.student ? { id: String(r.student._id), studentId: r.student.studentId, name: r.student.user?.fullName || '' } : null,
    advisor: r.advisor ? { id: String(r.advisor._id), name: r.advisor.user?.fullName || '' } : null,
    meetings: meetings.filter((m) => String(m.feedback) === String(r._id)).map((m) => ({ id: String(m._id), participantRole: m.participantRole, status: statusOf(m), scheduledAt: m.scheduledAt || null, requestedAt: m.createdAt || null })),
  }));
}

async function setReportReviewed(id, reviewed = true) {
  const feedback = await AdvisorFeedback.findOne({ _id: id, kind: 'PROBLEM' });
  if (!feedback) throw httpError('Report not found', 404);
  feedback.reviewed = Boolean(reviewed);
  feedback.reviewedAt = feedback.reviewed ? new Date() : null;
  await feedback.save();
  return { id: String(feedback._id), reviewed: feedback.reviewed, reviewedAt: feedback.reviewedAt };
}

// ---- Req. 160 / 161: meetings ----
// The Coordinator asks for a meeting with the advisor or with the student (never both together). The Coordinator
// does not set the time: the person picks one of the Coordinator's open office hour times, which books an office
// hour meeting (services/meetingService.book). Its time, mode and Meet link are copied here.

const OFFICE_MODES = { online: 'ONLINE', in_person: 'IN_PERSON' };
// Rows saved before times were picked from office hours
const OLD_STATUSES = { PENDING: 'SCHEDULED', CONFIRMED: 'SCHEDULED', TIME_PROPOSED: 'SCHEDULED' };
const statusOf = (m) => OLD_STATUSES[m.status] || m.status;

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
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  // The Coordinator writes the reason; it becomes the reason of the office hour meeting the person books (max 500)
  if (!notes) throw httpError('Write the reason for the meeting.', 400);
  if (notes.length > 500) throw httpError('The reason can be at most 500 characters.', 400);

  let feedback = null;
  let advisorId = body.advisorId || null;
  if (body.feedbackId) {
    feedback = await AdvisorFeedback.findOne({ _id: body.feedbackId, kind: 'PROBLEM' }).lean();
    if (!feedback) throw httpError('Report not found', 404);
    advisorId = String(feedback.advisor);
  }
  if (!advisorId) throw httpError('Choose the advisor the meeting is about.', 400);
  const advisor = await Advisor.findById(advisorId).lean();
  if (!advisor) throw httpError('Advisor not found', 404);

  let participantUser = advisor.user;
  let student = null;
  if (role === 'STUDENT') {
    // Only the student who sent the report can be met, and never together with the advisor
    if (!feedback) throw httpError('A meeting with a student must come from their report.', 400);
    student = await Student.findById(feedback.student).select('user').lean();
    if (!student) throw httpError('Student not found', 404);
    participantUser = student.user;
  }
  const open = await CoordinatorMeeting.exists({
    participantUser, advisor: advisor._id, feedback: feedback?._id || null, status: { $in: ['AWAITING_TIME', 'SCHEDULED'] },
  });
  if (open) throw httpError('There is already an open meeting with this person about this. Wait until it is completed.', 409);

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
    notes,
    status: 'AWAITING_TIME',
    createdBy: coordinatorUserId,
    flagsAtMeeting,
  });
  if (feedback && !feedback.reviewed) await setReportReviewed(feedback._id, true);
  const officeHours = require('./officeHourService');
  const times = await officeHours.openSlots([coordinatorUserId]);
  await notifyParticipant(meeting, 'Meeting with the Coordinator', 'The Coordinator asked to meet you. Choose one of the Coordinator\'s open times in Office Hours, on the Book a Meeting tab.', 'REQUESTED');
  return { ...meeting.toObject(), openTimes: times.length };
}

/**
 * Keeps each scheduled request in step with its office hour meeting: a moved meeting moves here too, and a cancelled
 * one sends the request back to waiting for a time.
 */
async function syncWithOfficeHours(filter = {}) {
  const Meeting = require('../models/Meeting');
  const rows = await CoordinatorMeeting.find({ ...filter, status: 'SCHEDULED', officeMeeting: { $ne: null } });
  if (!rows.length) return;
  const booked = await Meeting.find({ _id: { $in: rows.map((r) => r.officeMeeting) } }).select('status startsAt mode meetLink').lean();
  const byId = new Map(booked.map((m) => [String(m._id), m]));
  for (const row of rows) {
    const office = byId.get(String(row.officeMeeting));
    if (!office || office.status === 'Cancelled') {
      Object.assign(row, { status: 'AWAITING_TIME', officeMeeting: null, scheduledAt: null, mode: null, meetingLink: null });
      await row.save();
      // Req. 161: the request waits for a new time, so tell the person to choose one (office hours already told them
      // the meeting was cancelled)
      await notifyParticipant(row, 'Choose a new meeting time',
        'Your meeting with the Coordinator was cancelled. Choose a new time on the Book a Meeting tab in Office Hours.', 'TIME_NEEDED');
      continue;
    }
    const mode = OFFICE_MODES[office.mode] || row.mode;
    const link = office.mode === 'online' ? office.meetLink || null : null;
    if (String(row.scheduledAt) !== String(office.startsAt) || row.mode !== mode || row.meetingLink !== link) {
      Object.assign(row, { scheduledAt: office.startsAt, mode, meetingLink: link });
      await row.save();
    }
  }
}

function meetingView(m, { forCoordinator = false } = {}) {
  const view = {
    id: String(m._id),
    participantRole: m.participantRole,
    scheduledAt: m.scheduledAt || null,
    mode: m.mode || null,
    notes: m.notes,
    meetingLink: m.meetingLink || null,
    officeMeetingId: m.officeMeeting ? String(m.officeMeeting) : null,
    status: statusOf(m),
    outcome: m.outcome,
    completedAt: m.completedAt,
    term: m.term,
    requestedAt: m.createdAt,
  };
  if (forCoordinator) {
    view.advisor = m.advisor?.user ? { id: String(m.advisor._id), name: m.advisor.user.fullName } : { id: String(m.advisor) };
    view.participant = m.participantUser?.fullName ? { name: m.participantUser.fullName, email: m.participantUser.email } : null;
    view.feedbackId = m.feedback ? String(m.feedback) : null;
    view.improvement = (m.improvement || []).map((i) => ({ code: i.code, label: FLAG_LABELS[i.code], before: i.before, after: i.after, result: i.result }));
  }
  return view;
}

// Requests waiting for a time come first, then by meeting time, newest first
const byWhen = (a, b) => (a.scheduledAt ? 1 : 0) - (b.scheduledAt ? 1 : 0)
  || new Date(b.scheduledAt || b.requestedAt) - new Date(a.scheduledAt || a.requestedAt);

async function myMeetings(userId) {
  await syncWithOfficeHours({ participantUser: userId });
  const rows = await CoordinatorMeeting.find({ participantUser: userId }).lean();
  return rows.map((m) => meetingView(m)).sort(byWhen);
}

async function listMeetings({ advisorId, status } = {}) {
  const query = {};
  if (advisorId) query.advisor = advisorId;
  await syncWithOfficeHours(query);
  if (status) query.status = String(status).toUpperCase();
  const rows = await CoordinatorMeeting.find(query)
    .populate('participantUser', 'fullName email')
    .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } })
    .lean();
  return rows.map((m) => meetingView(m, { forCoordinator: true })).sort(byWhen);
}

async function participantMeeting(userId, id) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw httpError('Meeting not found', 404);
  const meeting = await CoordinatorMeeting.findById(id);
  if (!meeting || String(meeting.participantUser) !== String(userId)) throw httpError('Meeting not found', 404);
  return meeting;
}

// Req. 161 — the Coordinator's open office hour times the person can pick from
async function availableTimes(userId, id, now = new Date()) {
  const meeting = await participantMeeting(userId, id);
  if (meeting.status !== 'AWAITING_TIME') throw httpError('A time was already picked for this meeting.', 409);
  const officeHours = require('./officeHourService');
  return { timezone: 'Africa/Cairo', slots: await officeHours.openSlots([meeting.createdBy], now, { peopleIds: [userId] }) };
}

// Req. 161 — books the picked time as an office hour meeting with the Coordinator
async function chooseTime(userId, id, body = {}, now = new Date()) {
  const meeting = await participantMeeting(userId, id);
  if (meeting.status !== 'AWAITING_TIME') throw httpError('A time was already picked for this meeting.', 409);
  const meetingService = require('./meetingService');
  // The reason the Coordinator wrote when asking for the meeting is the office hour meeting's reason. Older meetings
  // without one get a standard sentence.
  const reason = meeting.notes?.trim() || (meeting.participantRole === 'STUDENT'
    ? 'Meeting with the Coordinator about your report on your advisor.'
    : 'Meeting with the Coordinator about your advising feedback.');
  const booked = await meetingService.book(userId, { slotId: body.slotId, mode: body.mode, reason: reason.slice(0, 500) }, now,
    { allowHostIds: [String(meeting.createdBy)] });
  const claimed = await CoordinatorMeeting.findOneAndUpdate(
    { _id: meeting._id, status: 'AWAITING_TIME' },
    { $set: { status: 'SCHEDULED', officeMeeting: booked.id, scheduledAt: booked.startsAt, mode: OFFICE_MODES[booked.mode] || null, meetingLink: booked.meetLink || null } },
    { new: true },
  );
  if (!claimed) throw httpError('A time was already picked for this meeting.', 409);
  await notificationService.notifyCoordinators({
    type: 'COORDINATOR_MEETING',
    title: 'Meeting time picked',
    message: `A meeting you asked for was booked for ${meetingWhen(claimed)}.`,
    relatedEntity: { kind: 'CoordinatorMeeting', id: claimed._id },
    metadata: { event: 'TIME_PICKED' },
  });
  return meetingView(claimed.toObject());
}

async function recordOutcome(id, body = {}) {
  await syncWithOfficeHours({ _id: id });
  const meeting = await CoordinatorMeeting.findById(id);
  if (!meeting) throw httpError('Meeting not found', 404);
  // A saved outcome can be edited (from the office hour meeting's details); the first one completes the meeting
  const editing = statusOf(meeting) === 'COMPLETED';
  if (!editing && statusOf(meeting) !== 'SCHEDULED') throw httpError('Only a meeting with a booked time can have an outcome.', 400);
  if (!editing && new Date(meeting.scheduledAt) > new Date()) throw httpError('Record the outcome after the meeting has taken place.', 400);
  const outcome = typeof body.outcome === 'string' ? body.outcome.trim() : '';
  if (!outcome) throw httpError('Write the outcome.', 400);
  meeting.outcome = outcome;
  if (!editing) {
    meeting.status = 'COMPLETED';
    meeting.completedAt = new Date();
  }
  await meeting.save();
  await notifyParticipant(meeting, editing ? 'Meeting outcome updated' : 'Meeting outcome recorded',
    editing ? 'The Coordinator updated the outcome of your meeting.' : 'The Coordinator recorded the outcome of your meeting.', 'COMPLETED');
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
 * The improvement check for one completed meeting. Ratings (at least 3) and schedule measures (days to send, slot changes, reopened) are final at the advising deadline, so they are compared
 * with the next term once its advising deadline has passed. The number of problem reports is compared with the next
 * term once it has ended. Returns one entry per flag reason, or `pending: true` per
 * reason not ready yet.
 */
// `overviews`: a Map of term name to a termOverview promise, shared by all the meetings of one request, so each term
// is worked out once.
async function improvementFor(meeting, terms, now = new Date(), overviews = new Map()) {
  if (!meeting.flagsAtMeeting?.length) return [];
  const idx = terms.findIndex((t) => t.name === meeting.term);
  const term = idx >= 0 ? terms[idx] : null;
  const next = idx >= 0 ? terms[idx + 1] : null;
  const overviewOf = async (t) => {
    if (!overviews.has(t.name)) overviews.set(t.name, termOverview(t));
    return (await overviews.get(t.name)).advisors.find((a) => a.advisorId === String(meeting.advisor));
  };

  const entries = [];
  for (const flag of meeting.flagsAtMeeting) {
    let after = null;
    let ready = false;
    if (RATING_FLAG(flag.code)) {
      // Rating closes at the advising deadline (req. 158), so the next term's averages are final then
      if (next?.advisingDeadline && new Date(next.advisingDeadline) <= now) {
        const row = await overviewOf(next);
        if (row?.ratings.enough) {
          ready = true;
          after = flag.code === 'LOW_OVERALL' ? row.ratings.overall : row.ratings.criteria[flag.code.slice(4).toLowerCase()];
        }
      }
    } else if (MEASURE_FLAGS[flag.code]) {
      if (next?.advisingDeadline && new Date(next.advisingDeadline) <= now) {
        const value = (await overviewOf(next))?.measures[MEASURE_FLAGS[flag.code]];
        // No value (no students or no schedules next term): nothing to compare, so it stays pending
        if (value !== null && value !== undefined) { ready = true; after = value; }
      }
    } else if (next && new Date(next.termEnd) <= now) {
      // Reports can be made at any time in a term, so the next term's count is final at its end
      const row = await overviewOf(next);
      ready = Boolean(row);
      after = row?.problemReports ?? null;
    }
    const result = ready ? compare(flag.code, flag.value, after) : null;
    entries.push({ code: flag.code, label: FLAG_LABELS[flag.code], before: flag.value, after: ready ? after : null, result, pending: !result });
  }
  return entries;
}

/** Stores finished improvement checks and notifies the Coordinators once per meeting (Req. 160). */
async function evaluateImprovements(now = new Date()) {
  // Also catch booked meetings cancelled in office hours, so the person is told to choose a new time
  await syncWithOfficeHours();
  const terms = await listTerms();
  const meetings = await CoordinatorMeeting.find({ status: 'COMPLETED', participantRole: 'ADVISOR', improvementNotifiedAt: null, 'flagsAtMeeting.0': { $exists: true } })
    .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } });
  let notified = 0;
  const overviews = new Map();
  for (const meeting of meetings) {
    const plain = meeting.toObject();
    plain.advisor = meeting.advisor?._id || meeting.advisor;
    const entries = await improvementFor(plain, terms, now, overviews);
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

async function advisorHistory(advisorId, now = new Date()) {
  if (!mongoose.Types.ObjectId.isValid(advisorId)) throw httpError('Advisor not found', 404);
  // Stored results are saved by the background job (server.js) and the seed; here results are worked out live,
  // so the page does not wait for a check across every advisor.
  const [advisor, terms, , advisorsNow] = await Promise.all([
    Advisor.findById(advisorId).populate('user', 'fullName email').lean(),
    listTerms(),
    syncWithOfficeHours({ advisor: advisorId }),
    activeAdvisors(),
  ]);
  if (!advisor) throw httpError('Advisor not found', 404);

  // Each started term is worked out once, all at the same time, and shared with the meeting results below
  const overviews = new Map();
  const started = terms.filter((x) => new Date(x.termStart) <= now);
  for (const t of started) overviews.set(t.name, termOverview(t, advisorsNow));

  const [feedback, meetings, ...termRows] = await Promise.all([
    AdvisorFeedback.find({ advisor: advisorId, kind: 'PROBLEM' })
      .populate({ path: 'student', select: 'studentId user', populate: { path: 'user', select: 'fullName' } }).lean(),
    CoordinatorMeeting.find({ advisor: advisorId }).populate('participantUser', 'fullName').lean(),
    ...started.map((t) => overviews.get(t.name)),
  ]);

  const events = [];
  // Flags per term, worked out from that term's numbers
  started.forEach((t, i) => {
    const row = termRows[i].advisors.find((a) => a.advisorId === String(advisorId));
    if (row?.flags.length) {
      const date = new Date(t.termEnd) < now ? t.termEnd : now;
      events.push({ type: 'FLAG', date, term: t.name, reasons: row.flags });
    }
  });

  for (const f of feedback) {
    events.push({
      type: 'FEEDBACK',
      date: f.createdAt,
      term: f.term,
      id: String(f._id),
      category: f.category,
      description: f.description,
      reviewed: f.reviewed,
      student: f.student ? { name: f.student.user?.fullName || '', studentId: f.student.studentId } : null,
    });
  }

  const results = await Promise.all(meetings.map((m) => (m.participantRole === 'ADVISOR' ? improvementFor(m, terms, now, overviews) : [])));
  meetings.forEach((m, i) => {
    events.push({
      type: 'MEETING',
      date: m.scheduledAt || m.createdAt,
      term: m.term,
      ...meetingView(m, { forCoordinator: true }),
      participant: m.participantUser ? { name: m.participantUser.fullName } : null,
      improvement: results[i],
    });
  });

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
  submitReport,
  listReports,
  setReportReviewed,
  scheduleMeeting,
  myMeetings,
  listMeetings,
  availableTimes,
  chooseTime,
  recordOutcome,
  improvementFor,
  evaluateImprovements,
  advisorHistory,
};
