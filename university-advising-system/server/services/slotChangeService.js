// Requirements: 43–48, 117 — advising slot-change details and decisions

/**
 * Slot-change request details, alternatives and decision logic.
 *
 * Supports the coordinator/advisor "Slot Change Request Details" requirements:
 *  1. View a request's full details (as stored in SlotChangeRequest).
 *  2. Compare the student's current slot against alternative slots of the same
 *     course/component in the term — showing remaining seats and timetable clashes.
 *  3. Approve/reject with an optional response note. Approval selects the exact
 *     replacement slot, revalidates capacity + clashes, then updates the schedule
 *     and both slot capacities atomically (same final seat cannot be assigned twice).
 */

const mongoose = require('mongoose');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const DraftSchedule = require('../models/DraftSchedule');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const { regularScheduleFilter } = require('../utils/currentSchedule');
const CourseSlot = require('../models/CourseSlot');
const CourseOffering = require('../models/CourseOffering');
const AcademicTerm = require('../models/AcademicTerm');
const { doSlotsOverlap, refreshWorkflowStatus } = require('./advisingService');
// Req. 117 — slot-change decisions notify the requesting student.
const notificationService = require('./notificationService');
const notificationTemplates = require('./notificationTemplates');
const { setWorkflowStatus } = require('../utils/workflowStatus');
const { sameSlot, hasSlotIdentity } = require('../utils/slotIdentity');

const EXPIRATION_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const EXPIRATION_START_DELAY_MS = 15 * 1000;
let expirationKickoffHandle = null;
let expirationIntervalHandle = null;

/** Shape a request the way the shared details view expects. */
async function formatRequest(request, student) {
  const populatedStudent = student
    || (await Student.findById(request.student)
      .populate('user', 'fullName email')
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } })
      .lean());

  return {
    _id: request._id,
    studentId: populatedStudent?.studentId || 'N/A',
    studentName: populatedStudent?.user?.fullName || 'N/A',
    studentEmail: populatedStudent?.user?.email || 'N/A',
    advisorName: populatedStudent?.advisor?.user?.fullName || 'Unassigned',
    advisorId: populatedStudent?.advisor?._id || null,
    courseCode: request.courseCode,
    componentType: request.componentType,
    currentGroup: request.currentGroup,
    preferenceNote: request.preferenceNote || '',
    status: request.status,
    advisorResponse: request.advisorResponse || '',
    replacementSlotId: request.replacementSlot ? String(request.replacementSlot) : '',
    submittedAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

/** The current slot for this request: matches course + componentType + group. */
async function findCurrentSlot(request, termDoc) {
  // Resolve the offering for this course in the term, then its slots.
  const courseQuery = { courseCode: request.courseCode.toUpperCase() };
  const offering = await CourseOffering.findOne({
    ...courseQuery ? { course: { $exists: true } } : {},
    term: termDoc?._id,
    publicationStatus: 'published',
  }).populate('course').lean();

  if (!offering) return null;

  const slots = await CourseSlot.find({ offering: offering._id, type: request.componentType }).lean();
  const match = slots.find((s) => String(s.groupNumber) === String(request.currentGroup));
  return match || null;
}

/** The most recent term, or the one a given schedule doc belongs to. */
async function resolveLatestTerm() {
  return (await AcademicTerm.findOne().sort({ createdAt: -1 }).lean())
    || (await AcademicTerm.findOne().lean());
}

function termKey(value) {
  return String(value || '').trim().toLowerCase();
}

async function findTermByReference(reference) {
  const value = String(reference || '').trim();
  if (!value) return null;

  const termByName = await AcademicTerm.findOne({ name: value }).lean();
  if (termByName) return termByName;
  if (mongoose.Types.ObjectId.isValid(value)) {
    return AcademicTerm.findById(value).lean();
  }
  return null;
}

/**
 * Reject (with an "Expired" response note) pending requests whose term's advising deadline has passed.
 * The schedule lookup covers requests created before term was stored on them.
 */
const EXPIRED_RESPONSE_NOTE = 'Expired: advising deadline passed';

async function expirePastDeadlineRequests(now = new Date()) {
  const referenceDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(referenceDate.getTime())) {
    throw new Error('A valid date is required to expire slot-change requests');
  }

  const [expiredTerms, pendingRequests] = await Promise.all([
    AcademicTerm.find({ advisingDeadline: { $lte: referenceDate } })
      .select('_id name')
      .lean(),
    SlotChangeRequest.find({ status: 'Pending' })
      .select('_id student term')
      .lean(),
  ]);
  if (!expiredTerms.length || !pendingRequests.length) return 0;

  const expiredTermKeys = new Set();
  expiredTerms.forEach((term) => {
    expiredTermKeys.add(termKey(term._id));
    expiredTermKeys.add(termKey(term.name));
  });

  const requestsWithoutTerm = pendingRequests.filter((request) => !termKey(request.term));
  const studentIds = [...new Set(requestsWithoutTerm.map((request) => String(request.student)))];
  const scheduleTermByStudent = new Map();
  if (studentIds.length) {
    const [drafts, processedSchedules] = await Promise.all([
      DraftSchedule.find({ student: { $in: studentIds } })
        .sort({ createdAt: -1 })
        .select('student term')
        .lean(),
      ProcessedSchedule.find({ student: { $in: studentIds } })
        .sort({ createdAt: -1 })
        .select('student term')
        .lean(),
    ]);

    drafts.forEach((schedule) => {
      const studentId = String(schedule.student);
      if (schedule.term && !scheduleTermByStudent.has(studentId)) {
        scheduleTermByStudent.set(studentId, schedule.term);
      }
    });
    processedSchedules.forEach((schedule) => {
      const studentId = String(schedule.student);
      if (schedule.term && !scheduleTermByStudent.has(studentId)) {
        scheduleTermByStudent.set(studentId, schedule.term);
      }
    });
  }

  const expiredRequests = pendingRequests.filter((request) => {
    const requestTerm = request.term || scheduleTermByStudent.get(String(request.student));
    return expiredTermKeys.has(termKey(requestTerm));
  });
  const expiredRequestIds = expiredRequests.map((request) => request._id);
  if (!expiredRequestIds.length) return 0;

  const result = await SlotChangeRequest.updateMany(
    { _id: { $in: expiredRequestIds }, status: 'Pending' },
    { $set: { status: 'Rejected', advisorResponse: EXPIRED_RESPONSE_NOTE } }
  );

  // Req. 6 — the students no longer have a pending request, so their workflow status moves on.
  const affectedStudentIds = [...new Set(expiredRequests.map((request) => String(request.student)))];
  await Promise.all(affectedStudentIds.map((studentId) => refreshWorkflowStatus(studentId)));

  return result.modifiedCount ?? result.nModified ?? 0;
}

// The request list must not wait for the deadline check (it costs several database round trips), so the list only
// starts it in the background, at most once a minute. The scheduler below also runs it, and opening or deciding a
// request still awaits it, so an expired request can never be decided.
const LIST_EXPIRATION_THROTTLE_MS = 60 * 1000;
let lastListExpirationAt = 0;

/** Returns the running check (a promise), or null when one was started less than a minute ago. */
function expirePastDeadlineRequestsInBackground(now = Date.now()) {
  if (now - lastListExpirationAt < LIST_EXPIRATION_THROTTLE_MS) return null;
  lastListExpirationAt = now;
  return expirePastDeadlineRequests().catch((error) => {
    lastListExpirationAt = 0; // try again on the next list request
    console.error('[slotChangeRequest] Expiration run failed:', error.message);
    return 0;
  });
}

function startExpirationScheduler() {
  if (process.env.NODE_ENV === 'test' || expirationIntervalHandle) return;

  const run = () => expirePastDeadlineRequests().catch((error) => {
    console.error('[slotChangeRequest] Expiration run failed:', error.message);
  });

  expirationKickoffHandle = setTimeout(run, EXPIRATION_START_DELAY_MS);
  if (typeof expirationKickoffHandle.unref === 'function') expirationKickoffHandle.unref();
  expirationIntervalHandle = setInterval(run, EXPIRATION_CHECK_INTERVAL_MS);
  if (typeof expirationIntervalHandle.unref === 'function') expirationIntervalHandle.unref();
}

function stopExpirationScheduler() {
  if (expirationKickoffHandle) clearTimeout(expirationKickoffHandle);
  if (expirationIntervalHandle) clearInterval(expirationIntervalHandle);
  expirationKickoffHandle = null;
  expirationIntervalHandle = null;
}

async function findScheduleDoc(studentId, termDoc) {
  // Draft first — advising students work on drafts. Match by the doc's actual
  // term name/id when known, otherwise take the student's most recent one.
  const draft = termDoc
    ? await DraftSchedule.findOne({
      student: studentId,
      term: { $in: [termDoc.name, termDoc._id.toString()] },
    })
    : await DraftSchedule.findOne({ student: studentId }).sort({ createdAt: -1 });
  if (draft) return { doc: draft, kind: 'draft' };

  const processed = await ProcessedSchedule.findOne(regularScheduleFilter(studentId)).sort({ createdAt: -1 });
  if (processed) return { doc: processed, kind: 'processed' };

  return { doc: null, kind: null };
}

/**
 * Req 43, 48: an Advisor may only open or decide requests of the students assigned to them.
 * Coordinators see every request.
 */
async function assertActorMayAccess(request, actor) {
  // A student may open only their own request (Req. 41): the timetable view of its slots.
  if (actor && actor.role === 'STUDENT') {
    const own = await Student.findOne({ user: actor.id, _id: request.student }).select('_id').lean();
    if (!own) {
      const error = new Error('Slot change request not found');
      error.statusCode = 404;
      throw error;
    }
    return;
  }
  if (!actor || actor.role !== 'ADVISOR') return;
  const advisor = await Advisor.findOne({ user: actor.id }).select('_id').lean();
  const student = await Student.findById(request.student).select('advisor').lean();
  if (!advisor || !student || !student.advisor || String(student.advisor) !== String(advisor._id)) {
    const error = new Error('This request belongs to a student who is not assigned to you');
    error.statusCode = 403;
    throw error;
  }
}

/**
 * Req 2: current slot vs available alternatives for the same course/component.
 * Each alternative shows remaining seats and whether it clashes with any other
 * slot in the student's schedule (excluding the slot being replaced).
 */
const getRequestDetails = async (requestId, actor) => {
  await expirePastDeadlineRequests();
  const request = await SlotChangeRequest.findById(requestId).lean();
  if (!request) {
    const error = new Error('Slot change request not found');
    error.statusCode = 404;
    throw error;
  }
  await assertActorMayAccess(request, actor);

  const formatted = await formatRequest(request);
  const savedReplacementSlot = request.status === 'Approved' && request.replacementSlot
    ? await CourseSlot.findById(request.replacementSlot).lean()
    : null;
  // Prefer the term the student's draft schedule actually belongs to, falling
  // back to the most recent term. (Matching a regex over term names picked the
  // wrong term when more than one exists.)
  const studentDraft = await DraftSchedule.findOne({ student: request.student }).sort({ createdAt: -1 }).lean();
  const replacementTerm = savedReplacementSlot
    ? await AcademicTerm.findById(savedReplacementSlot.term).lean()
    : null;
  const requestTerm = await findTermByReference(request.term);
  const termDoc = replacementTerm
    || requestTerm
    || (studentDraft
      ? ((await AcademicTerm.findOne({ name: studentDraft.term }).lean())
        || (await resolveLatestTerm()))
      : (await resolveLatestTerm()));

  // Student's schedule for this term (draft first — advising students are on drafts).
  const { doc: scheduleDoc, kind: scheduleKind } = await findScheduleDoc(request.student, termDoc);
  const scheduleSlots = scheduleDoc?.slots || [];

  // The slot this request wants to leave.
  const currentSlotEntry = scheduleSlots.find(
    (s) => String(s.courseCode).toUpperCase() === request.courseCode.toUpperCase()
      && s.componentType === request.componentType
      && String(s.groupNumber) === String(request.currentGroup)
      && sameSlot(s, request)
  ) || scheduleSlots.find(
    (s) => String(s.courseCode).toUpperCase() === request.courseCode.toUpperCase()
      && s.componentType === request.componentType
      && String(s.groupNumber) === String(request.currentGroup)
  ) || null;

  // Resolve the original slot even after approval replaces it in the schedule.
  let originalCourseSlot = request.previousSlot
    ? { ...request.previousSlot, _id: request.previousSlot.slotId }
    : currentSlotEntry?.slotId
      ? await CourseSlot.findById(currentSlotEntry.slotId).lean()
      : null;
  let offeringId = originalCourseSlot?.offering;
  if (offeringId) {
    const offeringDoc = await CourseOffering.findById(offeringId).lean();
    if (!offeringDoc || offeringDoc.publicationStatus !== 'published') {
      offeringId = null;
    }
  }
  if (!offeringId && termDoc?._id) {
    const offerings = await CourseOffering.find({ term: termDoc._id, publicationStatus: 'published' })
      .populate('course', 'courseCode courseName')
      .lean();
    const offering = offerings.find(
      (item) => item.course?.courseCode?.toUpperCase() === request.courseCode.toUpperCase()
    );
    offeringId = offering?._id;
  }

  const sameOfferingSlots = offeringId
    ? await CourseSlot.find({ offering: offeringId, type: request.componentType }).lean()
    : [];
  if (!originalCourseSlot) {
    originalCourseSlot = sameOfferingSlots.find(
      (slot) => String(slot.groupNumber) === String(request.currentGroup)
    ) || null;
  }

  // All candidate slots of the same course+component in the term.
  const candidates = [];
  let currentSlotInfo = null;

  // The saved previous slot keeps what the student left (group, day, time, room). Its seats are read from the slot as
  // it is now: the saved count was taken before the student's seat was freed, and other students move after that.
  // A slot deleted since then falls back to the saved numbers.
  if (originalCourseSlot && request.previousSlot?.slotId) {
    const liveSlot = sameOfferingSlots.find((slot) => String(slot._id) === String(originalCourseSlot._id))
      || await CourseSlot.findById(originalCourseSlot._id).lean();
    if (liveSlot) {
      originalCourseSlot = {
        ...originalCourseSlot,
        maxCapacity: liveSlot.maxCapacity,
        assignedCount: liveSlot.assignedCount,
      };
    }
  }

  if (originalCourseSlot) {
    currentSlotInfo = {
      slotId: originalCourseSlot._id,
      groupNumber: originalCourseSlot.groupNumber,
      day: originalCourseSlot.day,
      startTime: originalCourseSlot.startTime,
      endTime: originalCourseSlot.endTime,
      room: originalCourseSlot.room,
      maxCapacity: originalCourseSlot.maxCapacity,
      assignedCount: originalCourseSlot.assignedCount || 0,
      remainingCapacity: Math.max(0, originalCourseSlot.maxCapacity - (originalCourseSlot.assignedCount || 0)),
    };

    let approvedSlot = savedReplacementSlot;
    if (request.status === 'Approved' && !approvedSlot) {
      const replacementEntry = scheduleSlots.find(
        (slot) => String(slot.courseCode).toUpperCase() === request.courseCode.toUpperCase()
          && slot.componentType === request.componentType
          && String(slot.groupNumber) !== String(request.currentGroup)
      );
      approvedSlot = replacementEntry?.slotId
        ? await CourseSlot.findById(replacementEntry.slotId).lean()
        : null;
      if (!approvedSlot && replacementEntry) {
        approvedSlot = sameOfferingSlots.find(
          (slot) => String(slot.groupNumber) === String(replacementEntry.groupNumber)
        ) || null;
      }
    }
    if (approvedSlot) formatted.replacementSlotId = String(approvedSlot._id);
    const otherSlots = scheduleSlots.filter(
      (slot) => !(
        slot.slotId
        && originalCourseSlot._id
        && String(slot.slotId) === String(originalCourseSlot._id)
      )
    );

    for (const slot of sameOfferingSlots) {
      const isApprovedReplacement = approvedSlot
        && String(slot._id) === String(approvedSlot._id);
      if (String(slot._id) === String(originalCourseSlot._id)) continue;
      if (request.status === 'Approved' && !isApprovedReplacement) continue;

      const remaining = Math.max(0, slot.maxCapacity - (slot.assignedCount || 0));
      const clash = approvedSlot ? null : otherSlots.find((existing) => doSlotsOverlap(slot, existing));
      candidates.push({
        slotId: slot._id,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        maxCapacity: slot.maxCapacity,
        assignedCount: slot.assignedCount || 0,
        remainingCapacity: remaining,
        isAvailable: approvedSlot ? true : remaining > 0,
        hasClash: Boolean(clash),
        clashWith: clash
          ? `${clash.courseCode} (${clash.componentType}) ${clash.day} ${clash.startTime}-${clash.endTime}`
          : null,
      });
    }
  }

  return {
    request: formatted,
    schedule: {
      kind: scheduleKind, // 'draft' | 'processed' | null
      term: termDoc?.name || null,
      slots: scheduleSlots,
    },
    currentSlot: currentSlotInfo,
    alternatives: candidates.sort((a, b) => (a.groupNumber > b.groupNumber ? 1 : -1)),
  };
};

/**
 * Req 3: approve or reject a slot-change request.
 * Reject keeps the schedule as-is (just records the response note).
 * Approve selects the exact replacement slot and:
 *   1. Revalidates capacity (atomic reservation so a seat can't be double-assigned)
 *   2. Revalidates timetable clashes against the schedule
 *   3. Updates the schedule doc (draft or processed) + both slot counters atomically
 */
const decideRequest = async (requestId, decision, responseNote, replacementSlotId, actor) => {
  const normalized = String(decision || '').toLowerCase();
  if (!['approve', 'reject'].includes(normalized)) {
    const error = new Error("Decision must be 'approve' or 'reject'");
    error.statusCode = 400;
    throw error;
  }

  await expirePastDeadlineRequests();
  const request = await SlotChangeRequest.findById(requestId);
  if (!request) {
    const error = new Error('Slot change request not found');
    error.statusCode = 404;
    throw error;
  }
  await assertActorMayAccess(request, actor);
  if (request.status !== 'Pending') {
    const error = new Error(`Request is already ${request.status.toLowerCase()}`);
    error.statusCode = 400;
    throw error;
  }

  if (normalized === 'reject') {
    request.status = 'Rejected';
    request.advisorResponse = responseNote || '';
    await request.save();

    const pendingLeftAfterReject = await SlotChangeRequest.countDocuments({
      student: request.student,
      status: 'Pending',
    });
    if (pendingLeftAfterReject === 0) {
      const studentDoc = await Student.findById(request.student);
      if (studentDoc && studentDoc.workflowStatus === 'Change Request Pending') {
        setWorkflowStatus(studentDoc, 'Ready for Student Review');
        studentDoc.blockingStep = 'Waiting on student review';
        await studentDoc.save();
      }
    }

    // Req. 117 — the requesting student learns the outcome.
    await notificationService.notifyStudent(
      request.student,
      notificationTemplates.slotChangeRejected({
        courseCode: request.courseCode,
        componentType: request.componentType,
        note: request.advisorResponse,
      })
    );

    return formatRequest(request.toObject());
  }

  // ── Approval path ────────────────────────────────────────────────────────
  if (!replacementSlotId || !mongoose.Types.ObjectId.isValid(replacementSlotId)) {
    const error = new Error('A replacement slot must be selected to approve a slot-change request');
    error.statusCode = 400;
    throw error;
  }

  // Same term resolution as the details view: the schedule's own term.
  const scheduleLookup = await findScheduleDoc(request.student, null);
  const termFromRequest = await findTermByReference(request.term);
  const termFromSchedule = termFromRequest || (scheduleLookup.doc?.term
    ? ((await AcademicTerm.findOne({ name: scheduleLookup.doc.term }).lean()) || (await resolveLatestTerm()))
    : (await resolveLatestTerm()));
  const termDoc = termFromSchedule;

  const student = await Student.findById(request.student);
  const { doc: scheduleDoc, kind: scheduleKind } = await findScheduleDoc(request.student, termDoc);
  if (!scheduleDoc) {
    const error = new Error('Student has no schedule to update for this term');
    error.statusCode = 404;
    throw error;
  }

  const matchesRequest = (s) => String(s.courseCode).toUpperCase() === request.courseCode.toUpperCase()
    && s.componentType === request.componentType
    && String(s.groupNumber) === String(request.currentGroup);
  // The slot the student asked about; an older request has none, so the first slot of its group is used.
  let slotIndex = hasSlotIdentity(request)
    ? scheduleDoc.slots.findIndex((s) => matchesRequest(s) && sameSlot(s, request))
    : -1;
  if (slotIndex === -1) slotIndex = scheduleDoc.slots.findIndex(matchesRequest);
  if (slotIndex === -1) {
    const error = new Error('The slot being replaced is not present in the student schedule');
    error.statusCode = 404;
    throw error;
  }
  const oldSlotEntry = scheduleDoc.slots[slotIndex];

  const newSlot = await CourseSlot.findById(replacementSlotId).populate({
    path: 'offering',
    populate: { path: 'course' },
  });
  if (!newSlot) {
    const error = new Error('Selected replacement slot not found');
    error.statusCode = 404;
    throw error;
  }
  if (newSlot.offering?.publicationStatus !== 'published') {
    const error = new Error('Selected replacement slot belongs to an unpublished course offering');
    error.statusCode = 400;
    throw error;
  }

  if (newSlot.type !== request.componentType) {
    const error = new Error(`Replacement slot must be of type '${request.componentType}'`);
    error.statusCode = 400;
    throw error;
  }

  // Revalidate timetable clash against all other slots in the schedule.
  const otherSlots = scheduleDoc.slots.filter((_, i) => i !== slotIndex);
  for (const existing of otherSlots) {
    if (doSlotsOverlap(newSlot, existing)) {
      const error = new Error(
        `Timetable clash: selected slot ${newSlot.day} ${newSlot.startTime}-${newSlot.endTime} overlaps with ${existing.courseCode} (${existing.componentType}) ${existing.day} ${existing.startTime}-${existing.endTime}`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // Atomic seat reservation — the same final seat cannot be assigned twice.
  // Old seat is released first only if the new seat is a different physical slot.
  // Draft entries carry no slotId, so the slot being left is found through its offering,
  // component type and group number.
  const oldCourseSlot = oldSlotEntry.slotId
    ? await CourseSlot.findById(oldSlotEntry.slotId).lean()
    : await CourseSlot.findOne({
      offering: newSlot.offering?._id,
      type: request.componentType,
      groupNumber: String(oldSlotEntry.groupNumber ?? request.currentGroup),
    }).lean();
  const oldSlotId = oldCourseSlot?._id || oldSlotEntry.slotId;
  const isSamePhysicalSlot = oldSlotId && String(oldSlotId) === String(newSlot._id);

  if (!isSamePhysicalSlot) {
    const reserved = await CourseSlot.findOneAndUpdate(
      { _id: newSlot._id, $expr: { $lt: ['$assignedCount', '$maxCapacity'] } },
      { $inc: { assignedCount: 1 } },
      { new: true }
    );
    if (!reserved) {
      const error = new Error(
        `Selected slot ${newSlot.groupNumber} (${newSlot.type}) is full. Capacity reached — seat could not be reserved.`
      );
      error.statusCode = 409;
      throw error;
    }
    if (oldSlotId) {
      await CourseSlot.findByIdAndUpdate(oldSlotId, { $inc: { assignedCount: -1 } });
    }
  }

  // Update the schedule document in place.
  const course = newSlot.offering?.course;
  request.previousSlot = {
    slotId: oldSlotId,
    offering: oldCourseSlot?.offering,
    groupNumber: oldSlotEntry.groupNumber ?? oldCourseSlot?.groupNumber,
    day: oldSlotEntry.day || oldCourseSlot?.day,
    startTime: oldSlotEntry.startTime || oldCourseSlot?.startTime,
    endTime: oldSlotEntry.endTime || oldCourseSlot?.endTime,
    room: oldSlotEntry.room || oldCourseSlot?.room,
    maxCapacity: oldCourseSlot?.maxCapacity,
    assignedCount: oldCourseSlot?.assignedCount,
  };
  scheduleDoc.slots[slotIndex] = {
    slotId: newSlot._id,
    courseCode: course?.courseCode || oldSlotEntry.courseCode,
    courseName: course?.courseName || oldSlotEntry.courseName,
    componentType: newSlot.type,
    groupNumber: newSlot.groupNumber,
    day: newSlot.day,
    startTime: newSlot.startTime,
    endTime: newSlot.endTime,
    room: newSlot.room,
    instructor: newSlot.offering?.instructors?.[0] || oldSlotEntry.instructor || 'TBA',
  };
  await scheduleDoc.save();

  request.status = 'Approved';
  request.advisorResponse = responseNote || '';
  request.replacementSlot = newSlot._id; // recorded for the audit trail
  await request.save();

  // The schedule stays 'Ready for Student Review' while any request for this
  // student is still Pending; it only moves on once all are resolved.
  const pendingLeft = await SlotChangeRequest.countDocuments({
    student: request.student,
    status: 'Pending',
  });
  if (pendingLeft === 0) {
    // All requests resolved — schedule can be reviewed/accepted by student and processed downstream.
    if (scheduleKind === 'draft') {
      scheduleDoc.status = 'Ready for Student Review';
      await scheduleDoc.save();
    }
    if (student && student.workflowStatus === 'Change Request Pending') {
      setWorkflowStatus(student, 'Ready for Student Review');
      student.blockingStep = 'Waiting on student review';
      await student.save();
    }
  }

  // Keep ProcessedSchedule and DraftSchedule slots synchronized when a slot change is approved
  if (scheduleKind === 'draft') {
    await ProcessedSchedule.findOneAndUpdate(
      { student: request.student, term: scheduleDoc.term },
      { $set: { slots: scheduleDoc.slots, scheduleStatus: 'Ready for Student Review' } }
    );
  } else if (scheduleKind === 'processed') {
    await DraftSchedule.findOneAndUpdate(
      { student: request.student, term: scheduleDoc.term },
      { $set: { slots: scheduleDoc.slots } }
    );
  }

  // Req. 117 — the requesting student learns the outcome and the new slot.
  await notificationService.notifyStudent(
    request.student,
    notificationTemplates.slotChangeApproved({
      courseCode: request.courseCode,
      componentType: request.componentType,
      slot: scheduleDoc.slots[slotIndex],
    })
  );

  return {
    ...(await formatRequest(request.toObject())),
    appliedTo: scheduleKind,
    replacementSlot: scheduleDoc.slots[slotIndex],
  };
};

module.exports = {
  getRequestDetails,
  decideRequest,
  expirePastDeadlineRequests,
  expirePastDeadlineRequestsInBackground,
  startExpirationScheduler,
  stopExpirationScheduler,
};
