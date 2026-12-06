// Requirements: 135, 137, 138, 140, 147 — Summer registration, seat holds and the waiting list

const mongoose = require('mongoose');
const Student = require('../models/Student');
const Course = require('../models/Course');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');
const SummerRegistration = require('../models/SummerRegistration');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const ServiceError = require('../utils/serviceError');
const { SUMMER_SEAT_STATUSES, SUMMER_ACTIVE_STATUSES } = require('../constants/statuses');
const rules = require('./summerRules');
const { groupsOf, hasFreeSeat, planSeat } = require('./summerSeating');
const notices = require('./summerNotificationService');
const templates = require('./notificationTemplates');

/** Runs `work(session)` in a transaction, which is retried when two requests touch the same seats. */
async function inTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/** Courses an approved "add summer course request" lets the student take above the limit (Req. 143). */
async function approvedAboveLimit(studentId, termId, session = null) {
  const requests = await ExtraHoursRequest.find({ student: studentId, term: termId, isSummer: true, status: 'APPROVED' })
    .select('courses.course')
    .session(session)
    .lean();
  return new Set(requests.flatMap((r) => r.courses.map((c) => String(c.course))));
}

/** Credit hours counted against the Summer limit: seats held or paid, without approved above-limit courses. */
const countedHours = (seats, exempt) => seats
  .filter((r) => !exempt.has(String(r.course?._id || r.course)))
  .reduce((sum, r) => sum + r.creditHours, 0);

const exceedsLimit = (term, seats, exempt, course) =>
  !exempt.has(String(course._id))
  && countedHours(seats, exempt) + course.creditHours > term.maxSummerCreditHours;

const slotsByOffering = async (offeringIds, session = null) => {
  const slots = await CourseSlot.find({ offering: { $in: offeringIds } }).session(session).lean();
  const map = new Map(offeringIds.map((id) => [String(id), []]));
  slots.forEach((s) => map.get(String(s.offering))?.push(s));
  return map;
};

/** The student's held and paid seats of the term, in the shape planSeat expects. */
function heldSeats(seats, slotMap, courseCodes) {
  return seats.map((r) => ({
    id: String(r._id),
    courseCode: courseCodes.get(String(r.course)) || 'another course',
    groups: groupsOf(slotMap.get(String(r.courseOffering)) || []),
    groupNumber: r.groupNumber,
    locked: Boolean(r.scheduleFinalizedAt),
  }));
}

const clashMessage = (courseCode, clashesWith) =>
  `${courseCode} has a time clash with ${clashesWith.length ? clashesWith.join(', ') : 'your other Summer courses'} in every available group.`;

async function takeSeats(slotIds, session) {
  for (const id of slotIds) {
    // eslint-disable-next-line no-await-in-loop
    const result = await CourseSlot.updateOne(
      { _id: id, $expr: { $lt: ['$assignedCount', '$maxCapacity'] } },
      { $inc: { assignedCount: 1 } },
      { session }
    );
    if (!result.modifiedCount) throw new ServiceError(409, 'That group has just filled up. Try again.', ['FULL']);
  }
}

async function freeSeats(slotIds, session) {
  if (!slotIds?.length) return;
  await CourseSlot.updateMany(
    { _id: { $in: slotIds }, assignedCount: { $gt: 0 } },
    { $inc: { assignedCount: -1 } },
    { session }
  );
}

/** A hold never runs past the registration deadline. */
const holdUntil = (term, now) =>
  new Date(Math.min(now.getTime() + term.summer.seatHoldMinutes * 60000, new Date(term.summer.registrationDeadline).getTime()));

async function loadOpenOffering(offeringId, session, now) {
  if (!mongoose.Types.ObjectId.isValid(offeringId)) throw new ServiceError(400, 'A valid offeringId is required.');
  const offering = await CourseOffering.findById(offeringId).session(session);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');
  const term = await rules.requireSummerTerm(offering.term, session);
   // Accept both published and draft courses (if voting is closed)
  if (!['published', 'draft'].includes(offering.publicationStatus) || rules.votingState(term, now) !== 'CLOSED') {
    throw new ServiceError(409, 'This course is not open for registration.');
  }
  if (rules.registrationDeadlinePassed(term, now) || term.summer.finalizedAt) {
    throw new ServiceError(409, `The ${term.name} registration deadline has passed.`);
  }
  const course = await Course.findById(offering.course).session(session);
  if (!course) throw new ServiceError(404, 'Course not found.');
  return { offering, term, course };
}

/**
 * Req. 137, 138 — registers a student for a published Summer offering, or puts them on its waiting list.
 * The system chooses the group, and may move another not-yet-finalized Summer course to make room.
 */
async function seatStudent({ studentId, offeringId, waitlist = false, now = new Date() }) {
  return inTransaction(async (session) => {
    // Serializes this student's registrations (see Student.summerSeatVersion).
    const student = await Student.findByIdAndUpdate(studentId, { $inc: { summerSeatVersion: 1 } }, { new: true, session });
    const { offering, term, course } = await loadOpenOffering(offeringId, session, now);

    const transcript = await rules.transcriptOf(student._id, session);
    const reason = rules.ineligibilityReason(course, student, transcript);
    if (reason) throw new ServiceError(409, reason, ['NOT_ELIGIBLE']);

    const mine = await SummerRegistration.find({ student: student._id, term: term._id, status: { $in: SUMMER_ACTIVE_STATUSES } })
      .session(session);
    const existing = mine.find((r) => String(r.courseOffering) === String(offering._id));
    if (existing && SUMMER_SEAT_STATUSES.includes(existing.status)) {
      throw new ServiceError(409, `You are already registered for ${course.courseCode}.`);
    }

    const seats = mine.filter((r) => SUMMER_SEAT_STATUSES.includes(r.status));
    const exempt = await approvedAboveLimit(student._id, term._id, session);
    if (exceedsLimit(term, seats, exempt, course)) {
      throw new ServiceError(
        409,
        `Registering ${course.courseCode} would exceed the ${term.maxSummerCreditHours} Summer credit-hour limit.`,
        ['CREDIT_LIMIT']
      );
    }

    const slotMap = await slotsByOffering([offering._id, ...seats.map((r) => r.courseOffering)], session);
    const seatCourses = await Course.find({ _id: { $in: seats.map((r) => r.course) } }).select('courseCode').session(session).lean();
    const codes = new Map(seatCourses.map((c) => [String(c._id), c.courseCode]));
    const incoming = { courseCode: course.courseCode, groups: groupsOf(slotMap.get(String(offering._id))) };
    const held = heldSeats(seats, slotMap, codes);

    const plan = planSeat(incoming, held);
    const { isRepeated, amount } = rules.priceOf(course, transcript);
    const base = {
      student: student._id,
      term: term._id,
      courseOffering: offering._id,
      course: course._id,
      creditHours: course.creditHours,
      isRepeated,
      amount,
      warningSentAt: null,
      paidAt: null,
      paymentMethod: null,
      refundedAt: null,
      closedAt: null,
      closeReason: null,
      scheduleFinalizedAt: null,
    };
    const save = async (fields) => SummerRegistration.findOneAndUpdate(
      { student: student._id, courseOffering: offering._id },
      { $set: { ...base, ...fields } },
      { upsert: true, new: true, session, setDefaultsOnInsert: true }
    );

    if (plan.reason) {
      if (plan.reason === 'CLASH') {
        throw new ServiceError(409, clashMessage(course.courseCode, plan.clashesWith), ['CLASH']);
      }
      if (!incoming.groups.length) throw new ServiceError(409, `${course.courseCode} has no slots yet.`);
      if (!waitlist) {
        throw new ServiceError(409, `${course.courseCode} is full. You can join its waiting list.`, ['FULL']);
      }
      const fit = planSeat(incoming, held, { ignoreCapacity: true });
      if (fit.reason) throw new ServiceError(409, clashMessage(course.courseCode, fit.clashesWith || []), ['CLASH']);
      if (existing) throw new ServiceError(409, `You are already on the ${course.courseCode} waiting list.`);
      const registration = await save({ status: 'Waitlisted', waitlistedAt: now, paymentDeadline: null, groupNumber: null, slots: [] });
      return { registration, course, moved: [] };
    }

    const moved = [];
    for (const move of plan.moves) {
      const seat = seats.find((r) => String(r._id) === move.id);
      const target = groupsOf(slotMap.get(String(seat.courseOffering))).find((g) => g.groupNumber === move.to);
      const slotIds = target.slots.map((s) => s._id);
      // eslint-disable-next-line no-await-in-loop
      await freeSeats(seat.slots, session);
      // eslint-disable-next-line no-await-in-loop
      await takeSeats(slotIds, session);
      seat.groupNumber = move.to;
      seat.slots = slotIds;
      // eslint-disable-next-line no-await-in-loop
      await seat.save({ session });
      moved.push({ courseCode: codes.get(String(seat.course)), from: move.from, to: move.to });
    }

    const group = incoming.groups.find((g) => g.groupNumber === plan.groupNumber);
    const slotIds = group.slots.map((s) => s._id);
    await takeSeats(slotIds, session);
    const registration = await save({
      status: 'Pending_Payment',
      paymentDeadline: holdUntil(term, now),
      waitlistedAt: null,
      groupNumber: plan.groupNumber,
      slots: slotIds,
    });
    return { registration, course, moved };
  });
}

/** Closes a registration and returns its seat, when it holds one. */
async function closeRegistration(registrationId, { from, status, reason, now = new Date() }) {
  return inTransaction(async (session) => {
    const registration = await SummerRegistration.findOne({ _id: registrationId, status: { $in: from } }).session(session);
    if (!registration) return null;
    
    // FIX: Free seats if any exist, regardless of status constant
    if (registration.slots && registration.slots.length > 0) {
      await freeSeats(registration.slots, session);
    }
    
    Object.assign(registration, { status, closeReason: reason, closedAt: now, slots: [], groupNumber: null, paymentDeadline: null });
    await registration.save({ session });
    return registration;
  });
}

/**
 * Req. 138 — hands freed seats of an offering to its waiting list, first come first served. A waiting student who
 * cannot take the seat right now (clash, limit) keeps their place and the next one is tried.
 */
async function promoteWaitlist(offeringId, now = new Date()) {
  const waiting = await SummerRegistration.find({ courseOffering: offeringId, status: 'Waitlisted' })
    .sort({ waitlistedAt: 1 })
    .lean();
  const promoted = [];
  for (const entry of waiting) {
    // eslint-disable-next-line no-await-in-loop
    const slots = await CourseSlot.find({ offering: offeringId }).lean();
    if (!groupsOf(slots).some(hasFreeSeat)) break;
    try {
      // eslint-disable-next-line no-await-in-loop
      const { registration, course } = await seatStudent({ studentId: entry.student, offeringId, waitlist: true, now });
      if (registration.status !== 'Pending_Payment') continue;
      promoted.push(registration);
      // eslint-disable-next-line no-await-in-loop
      await notices.toStudent(
        entry.student,
        templates.summerSeatOffered({ courseCode: course.courseCode, deadline: registration.paymentDeadline }),
        { email: true }
      );
    } catch (err) {
      if (!(err instanceof ServiceError)) throw err;
    }
  }
  return promoted;
}

const courseCodeOf = async (courseId) => (await Course.findById(courseId).select('courseCode').lean())?.courseCode || 'the course';

/** Req. 147 — releases every unpaid seat whose hold ran out, then offers the seats to the waiting lists. */
async function releaseExpiredSeats(now = new Date()) {
  // 1. We MUST select 'slots' so we have the IDs to free them
  const due = await SummerRegistration.find({ status: 'Pending_Payment', paymentDeadline: { $lte: now } })
    .select('_id slots') 
    .lean();
    
  const offerings = new Set();
  let released = 0;
  
  for (const registration of due) {
    // 2. Manually free the seats BEFORE closing the registration
    if (registration.slots && registration.slots.length > 0) {
      // eslint-disable-next-line no-await-in-loop
      await freeSeats(registration.slots);
    }

    // eslint-disable-next-line no-await-in-loop
    const closed = await closeRegistration(registration._id, {
      from: ['Pending_Payment'], status: 'Expired', reason: 'The seat was not paid in time.', now,
    });
    
    if (!closed) continue;
    released += 1;
    offerings.add(String(closed.courseOffering));
    
    // eslint-disable-next-line no-await-in-loop
    await notices.toStudent(
      closed.student,
      templates.summerSeatReleased({ courseCode: await courseCodeOf(closed.course) }),
      { email: true }
    );
  }
  
  for (const offeringId of offerings) {
    // eslint-disable-next-line no-await-in-loop
    await promoteWaitlist(offeringId, now);
  }
  return released;
}

// Req. 137, 138
async function register(userId, { offeringId, waitlist }) {
  const student = await rules.requireAdvisingStudent(userId);
  const { registration, course, moved } = await seatStudent({ studentId: student._id, offeringId, waitlist: waitlist === true });
  return { registration, courseCode: course.courseCode, moved };
}

/** Req. 138, 139 — gives up an unpaid seat or leaves a waiting list. */
async function withdraw(userId, registrationId) {
  const student = await rules.requireAdvisingStudent(userId);
  if (!mongoose.Types.ObjectId.isValid(registrationId)) throw new ServiceError(400, 'A valid registration id is required.');
  const registration = await SummerRegistration.findOne({ _id: registrationId, student: student._id });
  if (!registration) throw new ServiceError(404, 'Summer registration not found.');
  if (registration.status === 'Paid') {
    throw new ServiceError(409, 'A paid course cannot be given up. It is refunded only if the course is cancelled.');
  }
   if (registration.slots && registration.slots.length > 0) {
    await freeSeats(registration.slots);
  }
  const closed = await closeRegistration(registration._id, {
    from: ['Pending_Payment', 'Waitlisted'], status: 'Cancelled', reason: 'Given up by the student.',
  });
  if (!closed) throw new ServiceError(409, 'This registration is already closed.');
  await promoteWaitlist(closed.courseOffering);
  return closed;
}

const slotView = (s) => ({ type: s.type, groupNumber: s.groupNumber, day: s.day, startTime: s.startTime, endTime: s.endTime, room: s.room, instructor: s.instructor });

/** The student's registrations of a term as the pages show them. */
async function registrationViews(studentId, termId) {
  const registrations = await SummerRegistration.find({ student: studentId, term: termId })
    .populate('course', 'courseCode courseName creditHours')
    .populate('slots')
    .sort({ createdAt: 1 })
    .lean();
  const views = [];
  for (const r of registrations) {
    const position = r.status === 'Waitlisted'
      // eslint-disable-next-line no-await-in-loop
      ? await SummerRegistration.countDocuments({ courseOffering: r.courseOffering, status: 'Waitlisted', waitlistedAt: { $lte: r.waitlistedAt } })
      : null;
    views.push({
      id: r._id,
      offeringId: r.courseOffering,
      course: r.course,
      status: r.status,
      amount: r.amount,
      isRepeated: r.isRepeated,
      paymentDeadline: r.paymentDeadline,
      waitlistPosition: position,
      paidAt: r.paidAt,
      paymentMethod: r.paymentMethod,
      refundedAt: r.refundedAt,
      closeReason: r.closeReason,
      scheduleFinalized: Boolean(r.scheduleFinalizedAt),
      slots: (r.slots || []).map(slotView),
    });
  }
  return views;
}

/**
 * Req. 137 — everything the Summer Courses page needs: the term, the published courses the student may take (each
 * with what registering would do), their registrations and their add summer course requests.
 */
async function overview(userId, now = new Date()) {
  const student = await rules.requireAdvisingStudent(userId);
  const term = await rules.getCurrentSummerTerm(now);
  if (!term) return { term: null, offerings: [], registrations: [], requests: [] };

      const [offerings, transcript, registrations, exempt, requests] = await Promise.all([
    CourseOffering.find({ 
      term: term._id, 
      // Just look for any course that hasn't been cancelled
      publicationStatus: { $in: ['published', 'draft'] } 
    }).populate('course').lean(),
    rules.transcriptOf(student._id),
    registrationViews(student._id, term._id),
    approvedAboveLimit(student._id, term._id),
    ExtraHoursRequest.find({ student: student._id, term: term._id, isSummer: true }).sort({ createdAt: -1 }).lean(),
  ]);
  const seats = await SummerRegistration.find({ student: student._id, term: term._id, status: { $in: SUMMER_SEAT_STATUSES } }).lean();
  const slotMap = await slotsByOffering([...offerings.map((o) => o._id), ...seats.map((r) => r.courseOffering)]);
  const seatCourses = await Course.find({ _id: { $in: seats.map((r) => r.course) } }).select('courseCode').lean();
  const held = heldSeats(seats, slotMap, new Map(seatCourses.map((c) => [String(c._id), c.courseCode])));
  const open = !rules.registrationDeadlinePassed(term, now) && !term.summer.finalizedAt;

  // Registration follows voting, whatever an offering's publication status says before then.
  const votingClosed = rules.votingState(term, now) === 'CLOSED';
  const list = offerings
    .filter((o) => votingClosed && o.course && !rules.ineligibilityReason(o.course, student, transcript))
    .map((o) => {
      const groups = groupsOf(slotMap.get(String(o._id)) || []);
      const seatsLeft = groups.reduce((sum, g) => sum + Math.max(0, Math.min(...g.slots.map((s) => s.maxCapacity - s.assignedCount))), 0);
      const mine = registrations.find((r) => String(r.offeringId) === String(o._id) && SUMMER_ACTIVE_STATUSES.includes(r.status));
      const request = requests.find((r) => String(r.summerOffering) === String(o._id) && ['AWAITING_ADVISOR', 'PENDING', 'APPROVED'].includes(r.status));
      let state = 'AVAILABLE';
      let message = null;
      if (mine) state = mine.status === 'Waitlisted' ? 'WAITLISTED' : 'REGISTERED';
      else if (!open) state = 'CLOSED';
      else if (exceedsLimit(term, seats, exempt, o.course)) {
        state = 'OVER_LIMIT';
        message = `Above the ${term.maxSummerCreditHours} credit-hour limit.`;
      } else {
        const incoming = { courseCode: o.course.courseCode, groups };
        const plan = planSeat(incoming, held);
        const fit = plan.reason === 'FULL' ? planSeat(incoming, held, { ignoreCapacity: true }) : plan;
        if (fit.reason === 'CLASH') {
          state = 'CLASH';
          message = clashMessage(o.course.courseCode, fit.clashesWith);
        } else if (plan.reason === 'FULL') state = 'FULL';
      }
      const { amount, isRepeated } = rules.priceOf(o.course, transcript);
      return {
        id: o._id,
        course: { id: o.course._id, courseCode: o.course.courseCode, courseName: o.course.courseName, creditHours: o.course.creditHours },
        amount,
        isRepeated,
        seatsLeft,
        state,
        message,
        requestStatus: request?.status || null,
      };
    })
    .sort((a, b) => a.course.courseCode.localeCompare(b.course.courseCode));

  return {
    term: rules.termSummary(term, now),
    onProbation: student.academicStanding === 'PROBATION',
    registeredHours: seats.reduce((sum, r) => sum + r.creditHours, 0),
    countedHours: countedHours(seats, exempt),
    offerings: list,
    registrations,
    requests: requests.map((r) => ({
      id: r._id,
      offeringId: r.summerOffering,
      courses: r.courses,
      status: r.status,
      response: r.coordinatorResponse || null,
      createdAt: r.createdAt,
    })),
  };
}

/** The Summer term's students who hold a seat or wait for one in an offering. Used by finalization. */
const activeRegistrationsOf = (offeringId, session = null) =>
  SummerRegistration.find({ courseOffering: offeringId, status: { $in: SUMMER_ACTIVE_STATUSES } }).session(session);

module.exports = {
  inTransaction,
  approvedAboveLimit,
  exceedsLimit,
  seatStudent,
  freeSeats,
  closeRegistration,
  promoteWaitlist,
  releaseExpiredSeats,
  register,
  withdraw,
  overview,
  registrationViews,
  activeRegistrationsOf,
  courseCodeOf,
};
