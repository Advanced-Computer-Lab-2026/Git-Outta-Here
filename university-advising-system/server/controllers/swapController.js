// Requirements: 35–42 — schedule swaps and slot-change requests (student side)

const { successResponse, errorResponse } = require('../utils/response');
const Student = require('../models/Student');
const SwapRequest = require('../models/SwapRequest');
const AcademicTerm = require('../models/AcademicTerm');
const Course = require('../models/Course');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const ScheduleTemplate = require('../models/ScheduleTemplate');
// Req. 117 — swap notifications for normal students
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');
const { setWorkflowStatus } = require('../utils/workflowStatus');
const swapExpiryService = require('../services/swapExpiryService');
const { sameSlot, hasSlotIdentity } = require('../utils/slotIdentity');

// Req. 38 ... view my submitted requests
exports.getMySwapRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    
    // ONLY NORMLA STUDENTTSSS
    if (student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Whole-schedule swaps are for normal students only', 403);
    }

    // Req. 38 — past-deadline Open requests are Expired before the list is read
    // (the scheduler also does this every 15 minutes).
    await swapExpiryService.expirePastDeadlineSwaps();
    const requests = await SwapRequest.find({ requester: student._id }).sort({ createdAt: -1 });
    return successResponse(res, requests, 'My swap requests fetched');
  } catch (e) { next(e); }
};

// Req. 39 — Withdraw my open swap request
exports.withdrawSwapRequest = async (req, res, next) => {
  try {
    const request = await SwapRequest.findById(req.params.id);
    if (!request) return errorResponse(res, 'Swap request not found', 404);

    // Only the student who made the request may withdraw it.
    const me = await Student.findOne({ user: req.user.id }).select('_id');
    if (!me || String(request.requester) !== String(me._id)) {
      return errorResponse(res, 'You can only withdraw your own swap requests', 403);
    }

    if (request.status !== 'Open') {
      return errorResponse(res, 'Only open requests can be withdrawn', 400);
    }

    const term = await AcademicTerm.findOne({ name: request.term });
    if (term && new Date() > new Date(term.scheduleSwapDeadline)) {
      return errorResponse(res, 'The schedule swap deadline has passed. You cannot withdraw.', 400);
    }

       request.status = 'Withdrawn';
    await request.save();
    const student = await Student.findById(request.requester);
    if (student) {
      setWorkflowStatus(student, 'Swap Withdrawn');
      student.blockingStep = 'None';
      await student.save();
    }

    return successResponse(res, {}, 'Swap request withdrawn');
  } catch (e) { next(e); }
};
// Req. 40 — Submit a slot change request
exports.submitSlotChange = async (req, res, next) => {
  try {
    const { courseCode, componentType, currentGroup, preferenceNote, slotId, slotDay, slotStartTime } = req.body;
    const slotRef = { slotId, slotDay, slotStartTime };
    
    // 1. Find the student
    const student = await Student.findOne({ user: req.user.id });
    if (!student) return errorResponse(res, 'Student not found', 404);

    // 2. Check their schedule status
    const sched = await ProcessedSchedule.findOne({ student: student._id });
    if (!sched || sched.scheduleStatus !== 'Ready for Student Review') {
      return errorResponse(res, 'Can only request changes during Review phase', 400);
    }

    // 👇 NEW: Check the advising deadline (Req. 40 Note)
    const term = await AcademicTerm.findOne({ name: sched.term });
    if (term && new Date() > new Date(term.advisingDeadline)) {
      return errorResponse(res, 'The advising deadline has passed. You cannot request changes.', 400);
    }

    // Req. 40 — the course (and component / group when given) must be in the student's schedule.
    const wanted = String(courseCode || '').trim().toUpperCase();
    const inSchedule = (sched.slots || []).some((slot) =>
      String(slot.courseCode).toUpperCase() === wanted
      && (!componentType || slot.componentType === componentType)
      && (!currentGroup || String(slot.groupNumber) === String(currentGroup))
      && sameSlot(slot, slotRef));
    if (!inSchedule) {
      return errorResponse(res, 'That course slot is not in your schedule', 400);
    }

    // A student may have only one pending request for the same course component (for example the CSEN 301
    // tutorial); a second one would show the advisor and coordinator the same request twice.
    const normalizeCode = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();
    const pendingRequests = await SlotChangeRequest.find({ student: student._id, status: 'Pending' }).lean();
    // With a slot, one pending request per slot; without one (older callers), per course component.
    const duplicate = pendingRequests.some((existing) =>
      normalizeCode(existing.courseCode) === normalizeCode(courseCode)
      && String(existing.componentType || '').toLowerCase() === String(componentType || '').toLowerCase()
      && (!hasSlotIdentity(slotRef) || !hasSlotIdentity(existing) || sameSlot({ slotId: existing.slotId, day: existing.slotDay, startTime: existing.slotStartTime }, slotRef)));
    if (duplicate) {
      return errorResponse(
        res,
        `You already have a pending slot-change request for ${String(courseCode).trim()}${componentType ? ` (${componentType})` : ''}. Wait for your advisor's answer or withdraw it first.`,
        409
      );
    }

    // 3. Save the request
    const request = await SlotChangeRequest.create({
      student: student._id,
      courseCode,
      componentType,
      currentGroup,
      slotId: slotId ? String(slotId) : undefined,
      slotDay: slotDay || undefined,
      slotStartTime: slotStartTime || undefined,
      term: sched.term,
      preferenceNote,
      status: 'Pending' // Default
    });
     setWorkflowStatus(student, 'Change Request Pending');
    student.blockingStep = 'Slot-change request awaiting advisor or coordinator decision';
    await student.save();

    // Req. 119 — the assigned advisor is notified of the new pending request.
    await notificationService.notifyStudentAdvisor(
      student,
      notificationTemplates.advisorSlotChangeSubmitted({
        studentId: student.studentId,
        courseCode: request.courseCode,
        componentType: request.componentType,
        currentGroup: request.currentGroup,
      })
    );

    return successResponse(res, request, 'Slot change requested', 201);
  } catch (e) { next(e); }
};
// Req. 41 — View my slot-change requests
exports.getMySlotRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const requests = await SlotChangeRequest.find({ student: student._id })
      .populate('replacementSlot')
      .sort({ createdAt: -1 })
      .lean();

    const allCourses = await Course.find({}).select('courseCode courseName').lean();
    const courseMap = new Map();
    allCourses.forEach((c) => {
      if (c.courseCode) {
        courseMap.set(c.courseCode.replace(/\s+/g, '').toUpperCase(), c.courseName);
      }
    });

    const enriched = requests.map((r) => {
      const codeKey = (r.courseCode || '').replace(/\s+/g, '').toUpperCase();
      return {
        ...r,
        courseName: courseMap.get(codeKey) || r.courseCode,
      };
    });

    return successResponse(res, enriched, 'My slot requests fetched');
  } catch (e) { next(e); }
};
// REQ. 35 — Submit a whole-schedule swap request
exports.createSwapRequest = async (req, res, next) => {
  try {
    const { desiredGroups } = req.body;
    const student = await Student.findOne({ user: req.user.id });

    if (!student || student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Only normal students can create swap requests', 403);
    }

    // Get current processed schedule
    const mySched = await ProcessedSchedule
      .findOne({ student: student._id, scheduleStatus: 'Processed' })
      .sort({ updatedAt: -1 });

    if (!mySched || !mySched.studyGroup) {
      return errorResponse(res, 'You do not have an assigned group or processed schedule', 400);
    }

    // Validate only ONE active swap request is allowed
    const activeRequest = await SwapRequest.findOne({ requester: student._id, status: 'Open' });
    if (activeRequest) {
      return errorResponse(res, 'You already have an active swap request. Withdraw it first.', 400);
    }

    // Req. 35 — the deadline is the swap deadline of the schedule's own term. Without that term the
    // deadline is unknown, so the request is refused rather than checked against another term.
    const term = await AcademicTerm.findOne({ name: mySched.term });
    if (!term) {
      return errorResponse(res, 'The term of your schedule could not be found, so a swap request cannot be submitted.', 400);
    }

    if (swapExpiryService.isPastSwapDeadline(term)) {
      return errorResponse(res, 'The schedule swap deadline has passed.', 400);
    }

    // Validate desired groups actually exist and match courses
    const mySet = [...new Set(mySched.slots.map(s => s.courseCode))].sort().join('|');
    const candidateTemplates = await ScheduleTemplate.find({
      term: mySched.term,
      studyGroup: { $in: desiredGroups }
    });

    const validDesiredGroups = candidateTemplates
      .filter(t => [...new Set(t.slots.map(s => s.courseCode))].sort().join('|') === mySet)
      .map(t => t.studyGroup);

    if (validDesiredGroups.length === 0) {
      return errorResponse(res, 'None of the desired groups have the exact same course-code set', 400);
    }

    const newRequest = await SwapRequest.create({
      requester: student._id,
      requesterGroup: mySched.studyGroup,
      desiredGroups: validDesiredGroups,
      term: mySched.term,
      status: 'Open'
    });

        setWorkflowStatus(student, 'Swap Request Open');
    student.blockingStep = 'Awaiting swap partner or approval';
    await student.save();

    // Req. 117 — confirm the request to its owner, then alert students whose
    // own open request can actually match it (mutual group + course-set match).
    await notificationService.notifyStudent(
      student,
      notificationTemplates.swapRequestOpened({
        requesterGroup: mySched.studyGroup,
        desiredGroups: validDesiredGroups,
        term: mySched.term,
      })
    );

    const candidates = await SwapRequest.find({
      _id: { $ne: newRequest._id },
      status: 'Open',
      term: mySched.term,
      requester: { $ne: student._id },
      desiredGroups: mySched.studyGroup,
      requesterGroup: { $in: validDesiredGroups },
    })
      .select('requester requesterGroup')
      .limit(50)
      .lean();

    const matchedStudentIds = [];
    for (const candidate of candidates) {
      const theirSched = await ProcessedSchedule.findOne({
        student: candidate.requester,
        scheduleStatus: 'Processed',
      }).lean();
      if (!theirSched) continue;

      const theirSet = [...new Set(theirSched.slots.map((s) => s.courseCode))].sort().join('|');
      if (theirSet === mySet) matchedStudentIds.push(candidate.requester);
    }

    await Promise.all(
      matchedStudentIds.map((studentId) =>
        notificationService.notifyStudent(
          studentId,
          notificationTemplates.swapRequestAvailable({
            requesterGroup: mySched.studyGroup,
            desiredGroups: validDesiredGroups,
            term: mySched.term,
          })
        )
      )
    );

    return successResponse(res, newRequest, 'Swap request created successfully', 201);
  } catch (e) { next(e); }
};

// REQ. 36 — View open requests eligible to complete (same term and courses, requester wants my group)
exports.getEligibleOpenSwaps = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    if (!student || student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Only normal students can view swaps', 403);
    }

    const mySched = await ProcessedSchedule
      .findOne({ student: student._id, scheduleStatus: 'Processed' })
      .sort({ updatedAt: -1 });

    if (!mySched || !mySched.studyGroup) {
      return errorResponse(res, 'You do not have an assigned group or processed schedule', 400);
    }

    // Req. 36 — after the swap deadline no request can be completed, so none is listed.
    // Past-deadline requests are also expired here so the Open filter below cannot return them.
    const term = await AcademicTerm.findOne({ name: mySched.term }).select('scheduleSwapDeadline').lean();
    if (swapExpiryService.isPastSwapDeadline(term)) {
      await swapExpiryService.expirePastDeadlineSwaps();
      return successResponse(res, [], 'The schedule swap deadline has passed');
    }

    // Req. 36 — a request is shown when the requester wants MY group and has the same
    // courses in the same term. The viewer does not need a swap request of their own.
    const requests = await SwapRequest.find({
      status: 'Open',
      term: mySched.term,
      requester: { $ne: student._id },
      desiredGroups: mySched.studyGroup,
    }).populate('requester', 'user');

    const mySet = [...new Set(mySched.slots.map(s => s.courseCode))].sort().join('|');
    const eligibleRequests = [];

    for (let reqObj of requests) {
      const theirSched = await ProcessedSchedule.findOne({
        student: reqObj.requester._id,
        scheduleStatus: 'Processed'
      });

      if (theirSched) {
        const theirSet = [...new Set(theirSched.slots.map(s => s.courseCode))].sort().join('|');
        
        // Exact course match check
        if (mySet === theirSet) {
          eligibleRequests.push({
            _id: reqObj._id,
            requesterGroup: reqObj.requesterGroup,
            desiredGroups: reqObj.desiredGroups,
            term: reqObj.term,
            createdAt: reqObj.createdAt,
            requesterSchedule: theirSched.slots
          });
        }
      }
    }

    return successResponse(res, eligibleRequests, 'Eligible swap requests fetched');
  } catch (e) { next(e); }
};
// REQ. 37 — Complete an eligible open swap
exports.completeSwapRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const student = await Student.findOne({ user: req.user.id });

    if (!student || student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Only normal students can complete swaps', 403);
    }

    const request = await SwapRequest.findById(id);
    if (!request || request.status !== 'Open') {
      return errorResponse(res, 'Request is no longer open or does not exist', 400);
    }

    if (String(request.requester) === String(student._id)) {
      return errorResponse(res, 'You cannot complete your own swap request', 400);
    }

    const mySched = await ProcessedSchedule
      .findOne({ student: student._id, scheduleStatus: 'Processed' })
      .sort({ updatedAt: -1 });

    const theirSched = await ProcessedSchedule
      .findOne({ student: request.requester, scheduleStatus: 'Processed' })
      .sort({ updatedAt: -1 });

    if (!mySched || !theirSched) {
      return errorResponse(res, 'One or both students lack processed schedules', 400);
    }

    const term = await AcademicTerm.findOne({ name: request.term });
    if (term && new Date() > new Date(term.scheduleSwapDeadline)) {
      return errorResponse(res, 'The schedule swap deadline has passed.', 400);
    }

    if (!request.desiredGroups.includes(mySched.studyGroup)) {
      return errorResponse(res, 'Your current group is no longer in the desired groups for this request', 400);
    }

    if (mySched.term !== request.term || theirSched.term !== request.term) {
      return errorResponse(res, 'Term mismatch between students', 400);
    }

    const mySet = [...new Set(mySched.slots.map(s => s.courseCode))].sort().join('|');
    const theirSet = [...new Set(theirSched.slots.map(s => s.courseCode))].sort().join('|');
    if (mySet !== theirSet) {
      return errorResponse(res, 'Course-code sets no longer match exactly', 400);
    }
    const otherStudent = await Student.findById(request.requester);
    if (!otherStudent) {
      return errorResponse(res, 'The requesting student no longer exists', 400);
    }

    // Claim the request first. Only one caller can move it from Open to Completed, so if two
    // students complete the same request at once, the second gets a 409 and nothing is changed.
    const claimed = await SwapRequest.findOneAndUpdate(
      { _id: request._id, status: 'Open' },
      { $set: { status: 'Completed' } },
      { new: true }
    );
    if (!claimed) {
      return errorResponse(res, 'Another student has already completed this swap request', 409);
    }

    // Values before the swap, used to undo it if any save fails (standalone MongoDB has no
    // transactions), so a half-applied swap is never left behind.
    const myGroup = mySched.studyGroup;
    const theirGroup = theirSched.studyGroup;
    const mySlots = mySched.toObject().slots;
    const theirSlots = theirSched.toObject().slots;
    const before = {
      student: { studyGroup: student.studyGroup, workflowStatus: student.workflowStatus, blockingStep: student.blockingStep },
      other: { studyGroup: otherStudent.studyGroup, workflowStatus: otherStudent.workflowStatus, blockingStep: otherStudent.blockingStep },
    };

    try {
      mySched.studyGroup = theirGroup;
      mySched.slots = theirSlots;
      theirSched.studyGroup = myGroup;
      theirSched.slots = mySlots;

      student.studyGroup = theirGroup;
      setWorkflowStatus(student, 'Swap Completed');
      student.blockingStep = 'None';
      otherStudent.studyGroup = myGroup;
      setWorkflowStatus(otherStudent, 'Swap Completed');
      otherStudent.blockingStep = 'None';

      await mySched.save();
      await theirSched.save();
      await student.save();
      await otherStudent.save();
    } catch (swapErr) {
      await Promise.allSettled([
        ProcessedSchedule.updateOne({ _id: mySched._id }, { $set: { studyGroup: myGroup, slots: mySlots } }),
        ProcessedSchedule.updateOne({ _id: theirSched._id }, { $set: { studyGroup: theirGroup, slots: theirSlots } }),
        Student.updateOne({ _id: student._id }, { $set: before.student }),
        Student.updateOne({ _id: otherStudent._id }, { $set: before.other }),
        SwapRequest.updateOne({ _id: request._id, status: 'Completed' }, { $set: { status: 'Open' } }),
      ]);
      throw swapErr;
    }

    // Both students have new groups now, so any other open request either of them had is closed.
    await SwapRequest.updateMany(
      { requester: { $in: [student._id, otherStudent._id] }, status: 'Open' },
      { $set: { status: 'Completed' } }
    );

    // Req. 117 — both participants receive confirmation of their new group.
    await notificationService.notifyStudent(
      student,
      notificationTemplates.swapCompleted({
        newGroup: theirGroup,
        previousGroup: myGroup,
        term: request.term,
      })
    );
    await notificationService.notifyStudent(
      otherStudent,
      notificationTemplates.swapCompleted({
        newGroup: myGroup,
        previousGroup: theirGroup,
        term: request.term,
      })
    );

    return successResponse(res, {}, 'Swap completed successfully');
  } catch (e) { next(e); }
};
// Req. 42 — Withdraw a pending slot-change request
exports.withdrawSlotRequest = async (req, res, next) => {
  try {
    const request = await SlotChangeRequest.findById(req.params.id);
    // Req. 42 — a student can only withdraw their own request.
    if (request) {
      const me = await Student.findOne({ user: req.user.id }).select('_id').lean();
      if (!me || String(request.student) !== String(me._id)) {
        return errorResponse(res, 'You can only withdraw your own requests', 403);
      }
    }

    // Requirement: Only a Pending request may be withdrawn.
    if (!request || request.status !== 'Pending') {
      return errorResponse(res, 'Only pending requests can be withdrawn', 400);
    }

    request.status = 'Withdrawn';
    await request.save();
     const student = await Student.findById(request.student);
    if (student) {
      // The student goes back to "Ready for Student Review" only when no other request is still pending;
      // otherwise the status keeps showing the request that is still waiting for an answer.
      const stillPending = await SlotChangeRequest.exists({ student: student._id, status: 'Pending' });
      if (!stillPending) {
        setWorkflowStatus(student, 'Ready for Student Review');
        student.blockingStep = 'Waiting on student review';
        await student.save();
      }

      // Req. 119 — the assigned advisor learns the request was withdrawn.
      await notificationService.notifyStudentAdvisor(
        student,
        notificationTemplates.advisorSlotChangeWithdrawn({
          studentId: student.studentId,
          courseCode: request.courseCode,
          componentType: request.componentType,
          currentGroup: request.currentGroup,
        })
      );
    }
    
    return successResponse(res, {}, 'Slot request withdrawn');
  } catch (e) { next(e); }
};