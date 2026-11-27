// Requirements: 106, 110, 111, 112, 114 — graduation plan queries

/**
 * Req. 110 / 111 / 112: who may see which graduation plans, and how they are filtered and searched.
 *
 * Visibility rules
 *  - A private DRAFT is visible only to the Advisor who created it (Req. 106).
 *  - An Advisor sees the plans they created; a Coordinator sees every submitted plan (SUBMITTED, ACCEPTED, REJECTED).
 *
 * Filters (Req. 111) and search (Req. 112) are combined with AND on top of those visibility rules.
 *  - status      one or more of SUBMITTED, ACCEPTED, REJECTED (a draft can never be asked for by a Coordinator)
 *  - advisorId   the Advisor who created the plan
 *  - from / to   submission date, inclusive; a plan with no submission date falls back to its last update
 *  - q           student ID, or Advisor full name, or Advisor GUC email (case-insensitive, partial)
 */
const mongoose = require('mongoose');
const GraduationPlan = require('../models/GraduationPlan');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');

const SUBMITTED_STATUSES = ['SUBMITTED', 'ACCEPTED', 'REJECTED'];
const ALL_STATUSES = ['DRAFT', ...SUBMITTED_STATUSES];

const PLAN_POPULATE = [
  {
    path: 'student',
    select: 'studentId major currentSemester academicStanding advisingReason user',
    populate: { path: 'user', select: 'fullName email' }
  },
  {
    path: 'advisor',
    select: 'user status',
    populate: { path: 'user', select: 'fullName email' }
  }
];

class QueryError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const toObjectId = (value) => (value instanceof mongoose.Types.ObjectId ? value : new mongoose.Types.ObjectId(String(value)));

// Escape user text so it is matched literally inside a regular expression
function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// "SUBMITTED,accepted" or ["SUBMITTED"] -> ['SUBMITTED', 'ACCEPTED']; unknown values are reported
function parseStatuses(raw) {
  if (raw === undefined || raw === null || raw === '') return { statuses: [], invalid: [] };
  const parts = (Array.isArray(raw) ? raw : String(raw).split(','))
    .map((s) => String(s).trim().toUpperCase())
    .filter(Boolean);
  const statuses = [];
  const invalid = [];
  parts.forEach((s) => {
    if (!ALL_STATUSES.includes(s)) invalid.push(s);
    else if (!statuses.includes(s)) statuses.push(s);
  });
  return { statuses, invalid };
}

// 'YYYY-MM-DD' is a whole UTC day (start of day for `from`, end of day for `to`); a full ISO timestamp is exact
function parseDateBoundary(value, endOfDay) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
  const date = new Date(dateOnly ? `${text}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z` : text);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseDateRange(from, to) {
  const start = parseDateBoundary(from, false);
  const end = parseDateBoundary(to, true);
  if (start === undefined) throw new QueryError('Invalid "from" date. Use YYYY-MM-DD.');
  if (end === undefined) throw new QueryError('Invalid "to" date. Use YYYY-MM-DD.');
  if (start && end && start > end) throw new QueryError('The "from" date must not be after the "to" date.');
  if (!start && !end) return null;
  const range = {};
  if (start) range.$gte = start;
  if (end) range.$lte = end;
  return range;
}

// Date filter on the submission date, falling back to the last update when a plan has no submission date
function dateClause(range) {
  return { $or: [{ submittedAt: range }, { submittedAt: null, updatedAt: range }] };
}

// Req. 112: plans whose student ID, or whose Advisor's name or GUC email, contains the search text
async function searchClause(rawText) {
  const text = String(rawText || '').trim().replace(/\s+/g, ' ');
  if (!text) return null;
  const rx = new RegExp(escapeRegex(text), 'i');

  const [students, advisorUsers] = await Promise.all([
    Student.find({ studentId: rx }).select('_id').lean(),
    User.find({ role: 'ADVISOR', $or: [{ fullName: rx }, { email: rx }] }).select('_id').lean()
  ]);
  const advisors = advisorUsers.length
    ? await Advisor.find({ user: { $in: advisorUsers.map((u) => u._id) } }).select('_id').lean()
    : [];

  return {
    $or: [
      { student: { $in: students.map((s) => s._id) } },
      { advisor: { $in: advisors.map((a) => a._id) } }
    ]
  };
}

async function resolveViewer(user) {
  const role = String(user?.role || '').toUpperCase();
  const userId = user?.id || user?._id;
  const viewer = { role, userId, advisorIds: [], advisorId: null, assignedStudentIds: [] };
  if (role === 'ADVISOR') {
    const advisor = await Advisor.findOne({ user: userId }).select('_id').lean();
    // Older records stored the user id in the advisor field, so accept both
    viewer.advisorIds = [advisor?._id, userId].filter(Boolean).map(toObjectId);
    viewer.advisorId = advisor?._id || null;
    // An Advisor sees the plans of the advising students currently assigned to them.
    if (advisor) {
      const students = await Student.find({ advisor: advisor._id }).select('_id').lean();
      viewer.assignedStudentIds = students.map((st) => st._id);
    }
  }
  return viewer;
}

/**
 * Build the Mongo filter for a plan list.
 *  scope 'submitted': drafts are never included (Coordinator and Advisor "submitted plans" views).
 *  scope 'mine':      an Advisor also gets their own private drafts.
 * Returns { filter, baseFilter, empty } where baseFilter ignores the status filter (used for status counts)
 * and `empty` is true when the request can never match anything (for example a Coordinator asking for drafts).
 */
async function buildListFilter(user, query = {}, scope = 'submitted') {
  const viewer = await resolveViewer(user);
  if (!['COORDINATOR', 'ADVISOR'].includes(viewer.role)) {
    throw new QueryError('Forbidden: Only Advisors and Coordinators can view graduation plans.', 403);
  }

  const allowed = viewer.role === 'ADVISOR' && scope === 'mine' ? ALL_STATUSES : SUBMITTED_STATUSES;

  const { statuses, invalid } = parseStatuses(query.status);
  if (invalid.length) {
    throw new QueryError(`Unknown status "${invalid[0]}". Use ${SUBMITTED_STATUSES.join(', ')}.`);
  }

  const clauses = [];
  if (viewer.role === 'ADVISOR') {
    if (!viewer.advisorId) throw new QueryError('Advisor profile not found for this account.', 403);
    // Plans of the students assigned to this advisor; a draft only when this advisor wrote it.
    clauses.push({ student: { $in: viewer.assignedStudentIds } });
    clauses.push({ $or: [{ status: { $ne: 'DRAFT' } }, { advisor: { $in: viewer.advisorIds } }] });
  }

  if (query.advisorId) {
    if (!mongoose.isValidObjectId(query.advisorId)) throw new QueryError('Invalid advisor id.');
    clauses.push({ advisor: toObjectId(query.advisorId) });
  }

  const range = parseDateRange(query.from, query.to);
  if (range) clauses.push(dateClause(range));

  const search = await searchClause(query.q);
  if (search) clauses.push(search);

  const allowedClause = { status: { $in: allowed } };
  const baseFilter = { $and: [allowedClause, ...clauses] };

  const wanted = statuses.length ? statuses.filter((s) => allowed.includes(s)) : allowed;
  const empty = statuses.length > 0 && wanted.length === 0;
  const filter = { $and: [{ status: { $in: wanted } }, ...clauses] };

  return { viewer, filter, baseFilter, empty };
}

async function countByStatus(baseFilter) {
  const rows = await GraduationPlan.aggregate([{ $match: baseFilter }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const counts = { ALL: 0, DRAFT: 0, SUBMITTED: 0, ACCEPTED: 0, REJECTED: 0 };
  rows.forEach((r) => {
    counts[r._id] = r.n;
    counts.ALL += r.n;
  });
  return counts;
}

// Newest submission first; a plan with no submission date is placed by its last update
async function findPlans(filter, { skip = 0, limit = 0 } = {}) {
  const pipeline = [
    { $match: filter },
    { $addFields: { submittedOn: { $ifNull: ['$submittedAt', '$updatedAt'] } } },
    { $sort: { submittedOn: -1, _id: -1 } }
  ];
  if (skip) pipeline.push({ $skip: skip });
  if (limit) pipeline.push({ $limit: limit });
  const plans = await GraduationPlan.aggregate(pipeline);
  return GraduationPlan.populate(plans, PLAN_POPULATE);
}

// Distinct Advisors who created a visible plan, for the Coordinator's Advisor filter
async function advisorsWithPlans(allowedStatuses = SUBMITTED_STATUSES) {
  const rows = await GraduationPlan.aggregate([
    { $match: { status: { $in: allowedStatuses } } },
    { $group: { _id: '$advisor', count: { $sum: 1 } } }
  ]);
  const advisors = await Advisor.find({ _id: { $in: rows.map((r) => r._id) } })
    .populate('user', 'fullName email')
    .lean();
  const counts = new Map(rows.map((r) => [String(r._id), r.count]));
  return advisors
    .map((a) => ({
      _id: a._id,
      name: a.user?.fullName || 'Former advisor',
      email: a.user?.email || null,
      status: a.status,
      count: counts.get(String(a._id)) || 0
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Can this user open this plan? Returns null when allowed, otherwise { statusCode, message }.
 * Another person's private draft is reported as "not found" so its existence is not revealed.
 */
async function denyPlanAccess(user, plan) {
  const viewer = await resolveViewer(user);
  const planAdvisorId = String(plan.advisor?._id || plan.advisor);
  const notFound = { statusCode: 404, message: 'Graduation plan not found' };

  if (viewer.role === 'COORDINATOR') {
    return plan.status === 'DRAFT' ? notFound : null;
  }
  if (viewer.role === 'ADVISOR') {
    const isAuthor = viewer.advisorIds.some((id) => String(id) === planAdvisorId);
    const planStudentId = String(plan.student?._id || plan.student);
    const isAssigned = viewer.assignedStudentIds.some((id) => String(id) === planStudentId);
    // Another advisor's private draft stays hidden.
    if (plan.status === 'DRAFT' && !isAuthor) return notFound;
    if (isAssigned) return null;
    return { statusCode: 403, message: 'Forbidden: this plan belongs to a student who is not assigned to you.' };
  }
  if (viewer.role === 'STUDENT') {
    const student = await Student.findOne({ user: viewer.userId }).select('_id').lean();
    const planStudentId = String(plan.student?._id || plan.student);
    // Req. 114: a student sees only their own plan, and only once the Coordinator has accepted it
    if (student && String(student._id) === planStudentId && plan.status === 'ACCEPTED') return null;
    return plan.status === 'ACCEPTED' && student && String(student._id) !== planStudentId
      ? { statusCode: 403, message: 'Forbidden: You can only view your own graduation plan.' }
      : notFound;
  }
  return { statusCode: 403, message: 'Forbidden: You do not have access to this graduation plan.' };
}

module.exports = {
  SUBMITTED_STATUSES,
  ALL_STATUSES,
  PLAN_POPULATE,
  QueryError,
  escapeRegex,
  parseStatuses,
  parseDateBoundary,
  parseDateRange,
  dateClause,
  searchClause,
  buildListFilter,
  countByStatus,
  findPlans,
  advisorsWithPlans,
  denyPlanAccess
};
