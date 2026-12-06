// Requirements: 142–144 — "add summer course request": taking one course above the Summer credit-hour limit

const mongoose = require('mongoose');

const User = require('../models/User');
const Student = require('../models/Student');
const AcademicTerm = require('../models/AcademicTerm');
const Course = require('../models/Course');
const CourseOffering = require('../models/CourseOffering');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const SummerRegistration = require('../models/SummerRegistration');
const ServiceError = require('../utils/serviceError');
const { SUMMER_SEAT_STATUSES, SUMMER_ACTIVE_STATUSES } = require('../constants/statuses');
const { requireAdvisor, assertAssigned } = require('../utils/advisorScope');
const rules = require('./summerRules');
const registrationService = require('./summerRegistrationService');
const notificationService = require('./notificationService');
const notices = require('./summerNotificationService');
const templates = require('./notificationTemplates');

const UNDECIDED = ['AWAITING_ADVISOR', 'PENDING'];
const PROBATION_MESSAGE = 'Students on academic probation cannot take courses above the Summer credit-hour limit.';

async function historyEntry(action, status, userId, role, note) {
  const user = userId ? await User.findById(userId).select('fullName').lean() : null;
  return { action, status, actor: { user: userId || undefined, role, name: user?.fullName || 'System' }, note };
}

const codeList = (request) => request.courses.map((c) => c.courseCode).join(', ');

/** The Summer term of a request, refused once its registration deadline has passed (the request has expired). */
async function openTermOf(request, now = new Date()) {
  const term = await AcademicTerm.findById(request.term?._id || request.term);
  if (!rules.isConfigured(term) || rules.registrationDeadlinePassed(term, now) || term.summer.finalizedAt) {
    throw new ServiceError(400, 'The Summer registration deadline has passed. This request has expired.');
  }
  return term;
}

// Req. 142
async function create(userId, { offeringId, reason } = {}, now = new Date()) {
  if (!mongoose.Types.ObjectId.isValid(offeringId)) throw new ServiceError(400, 'A valid offeringId is required.');
  const student = await rules.requireAdvisingStudent(userId);
  if (student.academicStanding === 'PROBATION') throw new ServiceError(403, PROBATION_MESSAGE);

  const offering = await CourseOffering.findById(offeringId);
if (!offering || !['published', 'draft'].includes(offering.publicationStatus)) {
  throw new ServiceError(404, 'This course is not open for registration.');
}
  const term = await rules.requireSummerTerm(offering.term);
  if (rules.votingState(term, now) !== 'CLOSED') throw new ServiceError(409, 'This course is not open for registration.');
  if (rules.registrationDeadlinePassed(term, now) || term.summer.finalizedAt) {
    throw new ServiceError(409, `The ${term.name} registration deadline has passed.`);
  }
  const course = await Course.findById(offering.course);
  const transcript = await rules.transcriptOf(student._id);
  const ineligible = rules.ineligibilityReason(course, student, transcript);
  if (ineligible) throw new ServiceError(409, ineligible);

  const mine = await SummerRegistration.find({ student: student._id, term: term._id, status: { $in: SUMMER_ACTIVE_STATUSES } }).lean();
  if (mine.some((r) => String(r.courseOffering) === String(offering._id))) {
    throw new ServiceError(409, `You are already registered or waiting for ${course.courseCode}.`);
  }
  const exempt = await registrationService.approvedAboveLimit(student._id, term._id);
  const seats = mine.filter((r) => SUMMER_SEAT_STATUSES.includes(r.status));
  if (!registrationService.exceedsLimit(term, seats, exempt, course)) {
    throw new ServiceError(409, `${course.courseCode} fits within your credit-hour limit. Register for it directly.`);
  }
  if (await ExtraHoursRequest.exists({
    student: student._id, summerOffering: offering._id, isSummer: true, status: { $in: [...UNDECIDED, 'APPROVED'] },
  })) {
    throw new ServiceError(409, `You already have an add summer course request for ${course.courseCode}.`);
  }
  if (!student.advisor) throw new ServiceError(409, 'You have no assigned advisor to send the request to.');

  const { isRepeated, pricePerHour, amount } = rules.priceOf(course, transcript);
  const request = await ExtraHoursRequest.create({
    student: student._id,
    advisor: student.advisor,
    term: term._id,
    courses: [{ course: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: course.creditHours, isRepeated }],
    requestedCreditHours: course.creditHours,
    // The price the student pays when they register; the request itself is never paid.
    itemizedCost: {
      totalHours: course.creditHours,
      subtotals: [{ courseCode: course.courseCode, creditHours: course.creditHours, pricePerHour, subtotal: amount }],
      totalCost: amount,
    },
    status: 'AWAITING_ADVISOR',
    isSummer: true,
    summerOffering: offering._id,
    studentReason: String(reason || '').trim() || undefined,
    decisionHistory: [await historyEntry('SUBMITTED', 'Awaiting Advisor', userId, 'STUDENT')],
  });

  await notificationService.notifyStudentAdvisor(
    student,
    templates.summerRequestSubmitted({ studentId: student.studentId, courseCode: course.courseCode })
  );
  return request;
}

const findSummerRequest = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ServiceError(400, 'A valid request id is required.');
  const request = await ExtraHoursRequest.findOne({ _id: id, isSummer: true });
  if (!request) throw new ServiceError(404, 'Add summer course request not found.');
  return request;
};

// Req. 143 — the advisor forwards the request to the coordinator, or declines it.
async function advisorDecision(user, requestId, { decision, note } = {}) {
  const choice = String(decision || '').toUpperCase();
  if (!['FORWARD', 'DECLINE'].includes(choice)) throw new ServiceError(400, 'decision must be FORWARD or DECLINE.');
  const request = await findSummerRequest(requestId);
  const advisor = await requireAdvisor(user);
  await assertAssigned(advisor._id, request.student);
  if (request.status !== 'AWAITING_ADVISOR') throw new ServiceError(409, 'This request is no longer waiting for the advisor.');
  await openTermOf(request);

  const forward = choice === 'FORWARD';
  request.status = forward ? 'PENDING' : 'REJECTED';
  if (!forward && note) request.coordinatorResponse = String(note).trim();
  request.decisionHistory.push(await historyEntry(
    forward ? 'ADVISOR_FORWARDED' : 'ADVISOR_DECLINED',
    forward ? 'Pending' : 'Rejected',
    user.id,
    'ADVISOR',
    note
  ));
  await request.save();

  const student = await Student.findById(request.student).select('studentId');
  if (forward) {
    await notificationService.notifyCoordinators(
      templates.summerRequestForwarded({ studentId: student?.studentId, courseCode: codeList(request) })
    );
  } else {
    await notices.toStudent(request.student, templates.summerRequestDecided({ courseCode: codeList(request), approved: false, note }));
  }
  return request;
}

// Req. 143, 144 — called by the extra-hours decision route (Req. 87) for a forwarded request.
async function coordinatorDecision(request, status, note, userId) {
  await openTermOf(request);
  const approved = status === 'APPROVED';
  if (approved) {
    const student = await Student.findById(request.student).select('academicStanding');
    if (student?.academicStanding === 'PROBATION') throw new ServiceError(400, PROBATION_MESSAGE);
  }
  request.status = status;
  if (note) request.coordinatorResponse = note;
  request.decisionHistory.push(await historyEntry(
    approved ? 'COORDINATOR_APPROVED' : 'COORDINATOR_REJECTED', approved ? 'Approved' : 'Rejected', userId, 'COORDINATOR', note
  ));
  await request.save();
  await notices.toStudent(request.student, templates.summerRequestDecided({ courseCode: codeList(request), approved, note }));
  return request;
}

/** Req. 143 — requests still undecided at the registration deadline expire. */
async function expireRequests(term) {
  const open = await ExtraHoursRequest.find({ term: term._id, isSummer: true, status: { $in: UNDECIDED } });
  for (const request of open) {
    request.status = 'CANCELLED';
    request.cancellationReason = 'Expired at the Summer registration deadline.';
    request.cancelledAt = new Date();
    // eslint-disable-next-line no-await-in-loop
    request.decisionHistory.push(await historyEntry('EXPIRED', 'Expired', null, 'SYSTEM', request.cancellationReason));
    // eslint-disable-next-line no-await-in-loop
    await request.save();
  }
  return open.length;
}

module.exports = { create, advisorDecision, coordinatorDecision, expireRequests };
