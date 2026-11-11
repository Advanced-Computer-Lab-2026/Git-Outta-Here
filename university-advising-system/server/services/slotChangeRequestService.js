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
const CourseSlot = require('../models/CourseSlot');
const CourseOffering = require('../models/CourseOffering');
const AcademicTerm = require('../models/AcademicTerm');
const { doSlotsOverlap } = require('./advisingService');
// Req. 117 — slot-change decisions notify the requesting student.
const notificationService = require('./notificationService');
const notificationTemplates = require('./notificationTemplates');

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

  const processed = await ProcessedSchedule.findOne({ student: studentId }).sort({ createdAt: -1 });
  if (processed) return { doc: processed, kind: 'processed' };

  return { doc: null, kind: null };
}

/**
 * Req 2: current slot vs available alternatives for the same course/component.
 * Each alternative shows remaining seats and whether it clashes with any other
 * slot in the student's schedule (excluding the slot being replaced).
 */
exports.getRequestDetails = async (requestId) => {
  const request = await SlotChangeRequest.findById(requestId).lean();
  if (!request) {
    const error = new Error('Slot change request not found');
    error.statusCode = 404;
    throw error;
  }

  const formatted = await formatRequest(request);
  // Prefer the term the student's draft schedule actually belongs to, falling
  // back to the most recent term. (Matching a regex over term names picked the
  // wrong term when more than one exists.)
  const studentDraft = await DraftSchedule.findOne({ student: request.student }).sort({ createdAt: -1 }).lean();
  const termDoc = studentDraft
    ? ((await AcademicTerm.findOne({ name: studentDraft.term }).lean())
      || (await resolveLatestTerm()))
    : (await resolveLatestTerm());

  // Student's schedule for this term (draft first — advising students are on drafts).
  const { doc: scheduleDoc, kind: scheduleKind } = await findScheduleDoc(request.student, termDoc);
  const scheduleSlots = scheduleDoc?.slots || [];

  // The slot this request wants to leave.
  const currentSlotEntry = scheduleSlots.find(
    (s) => String(s.courseCode).toUpperCase() === request.courseCode.toUpperCase()
      && s.componentType === request.componentType
      && String(s.groupNumber) === String(request.currentGroup)
  ) || null;

  // All candidate slots of the same course+component in the term.
  const candidates = [];
  let currentSlotInfo = null;

  if (currentSlotEntry?.slotId) {
    const currentCourseSlot = await CourseSlot.findById(currentSlotEntry.slotId).lean();
    if (currentCourseSlot) {
      const offeringId = currentCourseSlot.offering;
      const sameOfferingSlots = await CourseSlot.find({
        offering: offeringId,
        type: request.componentType,
      }).lean();

      const offering = await CourseOffering.findById(offeringId).populate('course', 'courseCode courseName').lean();

      const otherSlots = scheduleSlots.filter(
        (s) => !(s.slotId && currentSlotEntry.slotId && String(s.slotId) === String(currentSlotEntry.slotId))
      );

      currentSlotInfo = {
        slotId: currentCourseSlot._id,
        groupNumber: currentCourseSlot.groupNumber,
        day: currentCourseSlot.day,
        startTime: currentCourseSlot.startTime,
        endTime: currentCourseSlot.endTime,
        room: currentCourseSlot.room,
        maxCapacity: currentCourseSlot.maxCapacity,
        assignedCount: currentCourseSlot.assignedCount || 0,
        remainingCapacity: Math.max(0, currentCourseSlot.maxCapacity - (currentCourseSlot.assignedCount || 0)),
      };

      for (const s of sameOfferingSlots) {
        if (String(s._id) === String(currentCourseSlot._id)) continue;
        const remaining = Math.max(0, s.maxCapacity - (s.assignedCount || 0));
        const clash = otherSlots.find((existing) => doSlotsOverlap(s, existing));
        candidates.push({
          slotId: s._id,
          groupNumber: s.groupNumber,
          day: s.day,
          startTime: s.startTime,
          endTime: s.endTime,
          room: s.room,
          maxCapacity: s.maxCapacity,
          assignedCount: s.assignedCount || 0,
          remainingCapacity: remaining,
          isAvailable: remaining > 0,
          hasClash: Boolean(clash),
          clashWith: clash
            ? `${clash.courseCode} (${clash.componentType}) ${clash.day} ${clash.startTime}-${clash.endTime}`
            : null,
        });
      }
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
exports.decideRequest = async (requestId, decision, responseNote, replacementSlotId, actor) => {
  const normalized = String(decision || '').toLowerCase();
  if (!['approve', 'reject'].includes(normalized)) {
    const error = new Error("Decision must be 'approve' or 'reject'");
    error.statusCode = 400;
    throw error;
  }

  const request = await SlotChangeRequest.findById(requestId);
  if (!request) {
    const error = new Error('Slot change request not found');
    error.statusCode = 404;
    throw error;
  }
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
        studentDoc.workflowStatus = 'Ready for Student Review';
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
  const termFromSchedule = scheduleLookup.doc?.term
    ? ((await AcademicTerm.findOne({ name: scheduleLookup.doc.term }).lean()) || (await resolveLatestTerm()))
    : (await resolveLatestTerm());
  const termDoc = termFromSchedule;

  const student = await Student.findById(request.student);
  const { doc: scheduleDoc, kind: scheduleKind } = await findScheduleDoc(request.student, termDoc);
  if (!scheduleDoc) {
    const error = new Error('Student has no schedule to update for this term');
    error.statusCode = 404;
    throw error;
  }

  const slotIndex = scheduleDoc.slots.findIndex(
    (s) => String(s.courseCode).toUpperCase() === request.courseCode.toUpperCase()
      && s.componentType === request.componentType
      && String(s.groupNumber) === String(request.currentGroup)
  );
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
  const oldSlotId = oldSlotEntry.slotId;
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
      scheduleDoc.status = 'READY_FOR_REVIEW';
      await scheduleDoc.save();
    }
    if (student && student.workflowStatus === 'Change Request Pending') {
      student.workflowStatus = 'Ready for Student Review';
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
