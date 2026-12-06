// Requirements: 135, 140, 148 — finalizing Summer offerings and students' Summer schedules

const mongoose = require('mongoose');
const AcademicTerm = require('../models/AcademicTerm');
const Student = require('../models/Student');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');
const SummerRegistration = require('../models/SummerRegistration');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const Payment = require('../models/Payment');
const ScheduleActivityLog = require('../models/ActivityLog');
const ServiceError = require('../utils/serviceError');
const { requireAdvisor, assignedStudentIds, assertAssigned } = require('../utils/advisorScope');
const rules = require('./summerRules');
const registrationService = require('./summerRegistrationService');
const paymentService = require('./summerPaymentService');
const requestService = require('./summerRequestService');
const notices = require('./summerNotificationService');
const templates = require('./notificationTemplates');

/**
 * Req. 135 — cancels one offering: frees its seats, refunds every paid registration to the wallet, closes the
 * others and removes the course from finalized Summer schedules. Returns what each affected student was refunded.
 */
async function cancelOffering(offeringId, term, now) {
  return registrationService.inTransaction(async (session) => {
    const offering = await CourseOffering.findById(offeringId).populate('course', 'courseCode').session(session);
    if (!offering || offering.publicationStatus === 'cancelled') return null; 
    const { courseCode } = offering.course;
    const registrations = await registrationService.activeRegistrationsOf(offering._id, session);
    const affected = [];

    for (const registration of registrations) {
      const paid = registration.status === 'Paid';
      if (paid) {
        // eslint-disable-next-line no-await-in-loop
        const student = await Student.findById(registration.student).select('user').session(session);
        // eslint-disable-next-line no-await-in-loop
        await paymentService.creditWallet(
          student.user,
          registration.amount,
          `Summer Tuition Refund: ${courseCode} (${term.name})`,
          { summerRegistration: registration._id },
          session
        );
        // eslint-disable-next-line no-await-in-loop
        await Payment.updateMany(
          { summerRegistration: registration._id, status: 'COMPLETED' },
          { $set: { status: 'REFUNDED' } },
          { session }
        );
      }
      Object.assign(registration, {
        status: paid ? 'Refunded' : 'Cancelled',
        refundedAt: paid ? now : null,
        closedAt: now,
        closeReason: 'The course did not reach its minimum enrolment.',
        slots: [],
        groupNumber: null,
        paymentDeadline: null,
      });
      // eslint-disable-next-line no-await-in-loop
      await registration.save({ session });
      affected.push({ student: registration.student, refunded: paid ? registration.amount : 0 });
    }

    await CourseSlot.updateMany({ offering: offering._id }, { $set: { assignedCount: 0 } }, { session });
    await ProcessedSchedule.updateMany(
      { term: term.name, 'slots.courseCode': courseCode },
      { $pull: { slots: { courseCode } }, $inc: { version: 1 } },
      { session }
    );
    offering.publicationStatus = 'cancelled';
    await offering.save({ session });
    return { courseCode, affected };
  });
}

// Req. 135
async function finalizeOfferings(termId, now = new Date()) {
  const term = await rules.requireSummerTerm(termId);
  if (!rules.registrationDeadlinePassed(term, now)) {
    throw new ServiceError(409, `${term.name} offerings can be finalized after the registration deadline.`);
  }
  if (term.summer.finalizedAt) throw new ServiceError(409, `${term.name} offerings are already finalized.`);

// AFTER
const offerings = await CourseOffering.find({ 
  term: term._id, 
  publicationStatus: { $in: ['published', 'draft'] } 
})
    .populate('course', 'courseCode')
    .lean();
  // Nothing can be paid after the deadline: close unpaid seats, waiting lists and undecided requests.
  const open = await SummerRegistration.find({ term: term._id, status: { $in: ['Pending_Payment', 'Waitlisted'] } }).select('_id').lean();
  for (const { _id } of open) {
    // eslint-disable-next-line no-await-in-loop
    await registrationService.closeRegistration(_id, {
      from: ['Pending_Payment', 'Waitlisted'], status: 'Expired', reason: 'The registration deadline passed.', now,
    });
  }
  await requestService.expireRequests(term);

  const confirmed = [];
  const cancelled = [];
   for (const offering of offerings) {
    const paid = await SummerRegistration.countDocuments({ courseOffering: offering._id, status: 'Paid' });
    // FIX: Fall back to the term's minVotes if minEnrollment is not set
    const minimum = offering.minEnrollment || term.summer.minVotes || 1; 
    
    if (paid >= minimum) {
      confirmed.push({ courseCode: offering.course.courseCode, paid, minEnrollment: minimum });
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const result = await cancelOffering(offering._id, term, now);
    if (!result) continue;
    const refunded = result.affected.reduce((sum, a) => sum + a.refunded, 0);
    cancelled.push({ courseCode: result.courseCode, paid, minEnrollment: minimum, refunded });
    for (const entry of result.affected) {
      // Req. 148
      // eslint-disable-next-line no-await-in-loop
      await notices.toStudent(
        entry.student,
        templates.summerCourseCancelled({ courseCode: result.courseCode, term: term.name, refunded: entry.refunded }),
        { email: true }
      );
    }
  }

  await AcademicTerm.updateOne({ _id: term._id }, { $set: { 'summer.finalizedAt': now } });
  return { term: term.name, confirmed, cancelled };
}

const slotSnapshot = (slot, courseCode, courseName, instructors) => ({
  slotId: String(slot._id),
  courseCode,
  courseName,
  componentType: slot.type,
  groupNumber: String(slot.groupNumber),
  day: slot.day,
  startTime: slot.startTime,
  endTime: slot.endTime,
  room: slot.room,
  instructor: slot.instructor || instructors?.[0] || '',
});

const paidRegistrations = (filter, session = null) => SummerRegistration.find({ ...filter, status: 'Paid' })
  .populate('course', 'courseCode courseName creditHours')
  .populate('courseOffering', 'instructors')
  .populate('slots')
  .sort({ createdAt: 1 })
  .session(session);

// Req. 140 — the students with paid Summer courses: an advisor's own students, or all for the coordinator.
async function schedules(user) {
  const term = await rules.getCurrentSummerTerm();
  if (!term) return { term: null, students: [] };
  const filter = { term: term._id };
  if (user.role === 'ADVISOR') {
    const advisor = await requireAdvisor(user);
    filter.student = { $in: await assignedStudentIds(advisor._id) };
  }
  const registrations = await paidRegistrations(filter).lean();
  const students = await Student.find({ _id: { $in: registrations.map((r) => r.student) } })
    .populate('user', 'fullName')
    .select('studentId major user')
    .lean();

  return {
    term: rules.termSummary(term),
    students: students
      .map((student) => {
        const mine = registrations.filter((r) => String(r.student) === String(student._id));
        return {
          id: student._id,
          studentId: student.studentId,
          name: student.user?.fullName || student.studentId,
          major: student.major,
          creditHours: mine.reduce((sum, r) => sum + r.creditHours, 0),
          finalized: mine.every((r) => r.scheduleFinalizedAt),
          courses: mine.map((r) => ({
            courseCode: r.course.courseCode,
            courseName: r.course.courseName,
            creditHours: r.creditHours,
            slots: r.slots.map((s) => slotSnapshot(s, r.course.courseCode, r.course.courseName, r.courseOffering?.instructors)),
          })),
        };
      })
      .sort((a, b) => a.studentId.localeCompare(b.studentId)),
  };
}

/**
 * Req. 140 — turns the student's paid Summer courses, in the groups they already hold, into the processed
 * schedule of the Summer term. Groups are not changed.
 */
async function finalizeSchedule(user, studentIdentifier) {
  const query = mongoose.Types.ObjectId.isValid(studentIdentifier)
    ? { _id: studentIdentifier }
    : { studentId: studentIdentifier };
  const student = await Student.findOne(query);
  if (!student) throw new ServiceError(404, 'Student not found.');
  if (user.role === 'ADVISOR') {
    const advisor = await requireAdvisor(user);
    await assertAssigned(advisor._id, student);
  }
  const term = await rules.getCurrentSummerTerm();
  if (!term) throw new ServiceError(404, 'There is no Summer term at the moment.');

  const schedule = await registrationService.inTransaction(async (session) => {
    const registrations = await paidRegistrations({ term: term._id, student: student._id }, session);
    if (!registrations.length) throw new ServiceError(409, 'This student has no paid Summer course to finalize.');
    if (registrations.every((r) => r.scheduleFinalizedAt)) {
      throw new ServiceError(409, `This student's ${term.name} schedule is already finalized.`);
    }
    const slots = registrations.flatMap((r) => r.slots.map((s) => (
      slotSnapshot(s, r.course.courseCode, r.course.courseName, r.courseOffering?.instructors)
    )));
    const existing = await ProcessedSchedule.findOne({ student: student._id, term: term.name }).session(session);
    const record = existing || new ProcessedSchedule({ student: student._id, term: term.name, version: 0 });
    record.slots = slots;
    record.scheduleStatus = 'Processed';
    record.status = 'ACTIVE';
    record.version = (record.version || 0) + 1;
    await record.save({ session });

    await SummerRegistration.updateMany(
      { _id: { $in: registrations.map((r) => r._id) } },
      { $set: { scheduleFinalizedAt: new Date() } },
      { session }
    );
    await ScheduleActivityLog.create([{
      studentId: student._id,
      action: 'PROCESSED',
      scheduleVersion: record.version,
      userId: user.id,
      scheduleSnapshot: { term: term.name, slots },
    }], { session });
    return record;
  });

  await notices.toStudent(student._id, templates.summerScheduleFinalized({ term: term.name }));
  return schedule;
}

module.exports = { finalizeOfferings, schedules, finalizeSchedule };
