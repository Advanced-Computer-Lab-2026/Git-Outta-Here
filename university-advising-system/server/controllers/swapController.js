const { successResponse, errorResponse } = require('../utils/responseUtils');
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


// Controller: Course swap requests workflow
exports.getAll = async (req, res, next) => {
  try {
    const requests = await SwapRequest.find({ status: 'Open' })
      .populate({
        path: 'requester', // <--- This is what the SwapRequest model uses
        select: 'studentId user studentType',
        populate: { path: 'user', select: 'fullName email' }
      });
    return successResponse(res, requests, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};
// Req. 38 ... view my submitted requests
exports.getMySwapRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    
    // ONLY NORMLA STUDENTTSSS
    if (student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Whole-schedule swaps are for normal students only', 403);
    }

        const requests = await SwapRequest.find({ requester: student._id }).sort({ createdAt: -1 });
    for (let reqObj of requests) {
      if (reqObj.status === 'Open') {
        const term = await AcademicTerm.findOne({ name: reqObj.term });
        if (term && new Date() > new Date(term.scheduleSwapDeadline)) {
          reqObj.status = 'Expired';
          await reqObj.save();
          
          //new: Update the student's workflow status
          student.workflowStatus = 'Swap Expired';
          student.blockingStep = 'None';
          await student.save();
        }
      }
    }//for the expire
    return successResponse(res, requests, 'My swap requests fetched');
  } catch (e) { next(e); }
};//natalie


// Req. 39 — Withdraw my open swap request
exports.withdrawSwapRequest = async (req, res, next) => {
  try {
    const request = await SwapRequest.findById(req.params.id);
    
    if (!request || request.status !== 'Open') {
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
      student.workflowStatus = 'Swap Withdrawn';
      student.blockingStep = 'None';
      await student.save();
    }

    return successResponse(res, {}, 'Swap request withdrawn');
  } catch (e) { next(e); }
};
// Req. 40 — Submit a slot change request
exports.submitSlotChange = async (req, res, next) => {
  try {
    const { courseCode, componentType, currentGroup, preferenceNote } = req.body;
    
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

    // 3. Save the request
    const request = await SlotChangeRequest.create({
      student: student._id,
      courseCode,
      componentType,
      currentGroup,
      term: sched.term,
      preferenceNote,
      status: 'Pending' // Default
    });
     student.workflowStatus = 'Change Request Pending';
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
// ==========================================
// REQ. 35 — Submit a whole-schedule swap request
// ==========================================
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

    // Check deadline
    // We use a fallback just in case the term name format differs slightly
    let term = await AcademicTerm.findOne({ name: mySched.term });
    if (!term) {
       term = await AcademicTerm.findOne({}); // Just grab the first term if exact match fails
    }
    
    if (term && new Date() > new Date(term.scheduleSwapDeadline)) {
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

        student.workflowStatus = 'Swap Request Open';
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

// ==========================================
// REQ. 36 — View open requests eligible to complete (MUTUAL MATCH ONLY)
// ==========================================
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

    // 1. Find MY active request (if I even have one)
    const myActiveRequest = await SwapRequest.findOne({ 
      requester: student._id, 
      status: 'Open' 
    });

    // If I haven't requested a swap myself, I shouldn't see anyone else's requests.
    if (!myActiveRequest) {
      return successResponse(res, [], 'Eligible swap requests fetched');
    }

    // 2. Find requests from other students where:
    // - They want to move to MY group
    // - I want to move to THEIR group (mutual match)
    const requests = await SwapRequest.find({
      status: 'Open',
      term: mySched.term,
      requester: { $ne: student._id },
      desiredGroups: mySched.studyGroup,                     // They want my group
      requesterGroup: { $in: myActiveRequest.desiredGroups } // They are in a group I want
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

    return successResponse(res, eligibleRequests, 'Eligible mutual swap requests fetched');
  } catch (e) { next(e); }
};
// ==========================================
// REQ. 37 — Complete an eligible open swap
// ==========================================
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
    // ATOMIC SWAP (No transaction for standalone MongoDB)
    try {
      const myGroup = mySched.studyGroup;
      const theirGroup = theirSched.studyGroup;
      const mySlots = mySched.slots;
      const theirSlots = theirSched.slots;

      // Swap ProcessedSchedules
      mySched.studyGroup = theirGroup;
      mySched.slots = theirSlots;

      theirSched.studyGroup = myGroup;
      theirSched.slots = mySlots;

      // Swap Student records
      const otherStudent = await Student.findById(request.requester);
      
      student.studyGroup = theirGroup;
      student.workflowStatus = 'Swap Completed';
      student.blockingStep = 'None';

      otherStudent.studyGroup = myGroup;
      otherStudent.workflowStatus = 'Swap Completed';
      otherStudent.blockingStep = 'None';
          request.status = 'Completed';

      // Execute all saves concurrently
      await Promise.all([
        mySched.save(),
        theirSched.save(),
        student.save(),
        otherStudent.save(),
        request.save(),
        // 👇 NEW: Find EVERY open request for BOTH students and mark them all as Completed
        SwapRequest.updateMany(
          { 
            requester: { $in: [student._id, otherStudent._id] }, 
            status: 'Open' 
          },
          { $set: { status: 'Completed' } }
        )
      ]);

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
    } catch (err) {
      throw err;
    }
  } catch (e) { next(e); }
};
// Req. 42 — Withdraw a pending slot-change request
exports.withdrawSlotRequest = async (req, res, next) => {
  try {
    const request = await SlotChangeRequest.findById(req.params.id);
    
    // Requirement: Only a Pending request may be withdrawn.
    if (!request || request.status !== 'Pending') {
      return errorResponse(res, 'Only pending requests can be withdrawn', 400);
    }

    request.status = 'Withdrawn';
    await request.save();
     const student = await Student.findById(request.student);
    if (student) {
      student.workflowStatus = 'Ready for Student Review';
      student.blockingStep = 'Waiting on student review';
      await student.save();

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