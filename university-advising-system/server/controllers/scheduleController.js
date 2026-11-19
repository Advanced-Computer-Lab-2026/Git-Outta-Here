  const ProcessedSchedule = require('../models/ProcessedSchedule');
  const ScheduleTemplate  = require('../models/ScheduleTemplate');
  const Course            = require('../models/Course');
  const Student           = require('../models/Student');
  const { successResponse, errorResponse } = require('../utils/responseUtils');
  const CourseOffering = require('../models/CourseOffering'); 
  const CourseSlot = require('../models/CourseSlot'); // 👈 ADD THIS AT THE VERY TOP
  // Req. 30 — Assign/reassign a normal student to a standard schedule group

  const DraftSchedule = require('../models/DraftSchedule');
  const AcademicTerm = require('../models/AcademicTerm');
  const advisingReminderService = require('../services/advisingReminderService');

  // Controller: Schedule retrieval, generation, and validation
  exports.getAll = async (req, res) => successResponse(res, [], 'Fetched successfully');
  exports.getById = async (req, res) => successResponse(res, { id: req.params.id }, 'Fetched record');
  exports.create = async (req, res) => successResponse(res, req.body, 'Created successfully', 201);
  exports.update = async (req, res) => successResponse(res, req.body, 'Updated successfully');
  exports.remove = async (req, res) => successResponse(res, { id: req.params.id }, 'Removed successfully');

  exports.assignGroup = async (req, res, next) => {
    try {
      const { studentId, studyGroup, term } = req.body;
      if (!studentId || !studyGroup || !term)
        return errorResponse(res, 'studentId, studyGroup, term required', 400);

      const student = await Student.findOne({ studentId, studentType: 'NORMAL' });
      if (!student) return errorResponse(res, 'Normal student not found', 404);

      const tpl = await ScheduleTemplate.findOne({
        major: student.major,
        semester: student.currentSemester,
        studyGroup,
        term,
      });
      if (!tpl) return errorResponse(res, 'No template for that major/semester/group/term', 404);

      student.workflowStatus = 'Schedule Assigned';
      student.blockingStep = 'None';
      student.studyGroup = studyGroup;
      await student.save();

      const schedule = await ProcessedSchedule.findOneAndUpdate(
        { student: student._id, term },
        {
          $set: {
            studyGroup,
            slots: tpl.slots,
            scheduleStatus: 'Processed',
          },
        },
        { upsert: true, new: true }
        
      );
  
       for (const slot of tpl.slots) {
      if (slot.slotId) { // 👈 USE slotId
        await CourseSlot.updateOne(
          { _id: slot.slotId }, // 👈 USE slotId
          { $inc: { assignedCount: 1 } }
        );
      }
    }

      // Requirement 123 — Automatically record schedule processing in ActivityLog
      const staffUserId = req.user?.id || req.user?._id;
      if (staffUserId) {
        const ActivityLog = require('../models/ActivityLog');
        await ActivityLog.create({
          studentId: student._id,
          action: 'PROCESSED',
          scheduleVersion: 1,
          userId: staffUserId,
          actionDate: new Date(),
          scheduleSnapshot: {
            term,
            studyGroup: String(studyGroup),
            slots: tpl.slots || [],
          },
        });
      }

      return successResponse(
        res,
        { student: { id: student._id, studyGroup }, schedule },
        'Student assigned to group'
      );
    } catch (e) { next(e); }
  };
  // ====================
  // Req. 31 — weekly schedule view
  // ====================
  exports.getWeeklySchedule = async (req, res, next) => {
    try {
      const me = req.user;
      const student = await Student.findOne({ studentId: req.params.studentId });
      if (!student) return errorResponse(res, 'Student not found', 404);

      const isOwner = me.id && me.id.toString() === student.user.toString();
      const isStaff = ['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'].includes(me.role);
      if (!isOwner && !isStaff) return errorResponse(res, 'Forbidden', 403);

            // 1. Try to find a Processed Schedule first
      let schedule = await ProcessedSchedule
        .findOne({ student: student._id })
        .sort({ updatedAt: -1 });
        
      let isDraft = false;

      // 2. If no processed schedule exists, check the Draft Schedule model
      if (!schedule) {
        const draft = await DraftSchedule
          .findOne({ student: student._id })
          .sort({ updatedAt: -1 });

        const hasDraftContent =
          (draft?.courses?.length || 0) > 0 || (draft?.slots?.length || 0) > 0;
        const workflowNotStarted =
          !student.workflowStatus || ['Not Started', 'Not Opened'].includes(student.workflowStatus);

        if (draft && (hasDraftContent || !workflowNotStarted)) {
          schedule = draft.toObject(); // Convert to plain object so we can add the status
          schedule.scheduleStatus = 'Draft';
          isDraft = true;
        }
      }

      if (!schedule) return errorResponse(res, 'No schedule', 404);

           //fix will add this to match the reqs strictly — status gating for owners
      if (isOwner && !isStaff) {
        // Normal Student: only Processed
        if (student.studentType === 'NORMAL') {
          if (schedule.scheduleStatus !== 'Processed') {
            return errorResponse(res, 'Schedule not yet available', 403);
          }
        }
        // Advising Student: Ready for Student Review, Ready to Process, or Processed
        if (student.studentType === 'ADVISING') {
          // ADDED: If it's a draft, students cannot see it (Req 31)
          if (isDraft || !['Ready for Student Review', 'Ready to Process', 'Processed'].includes(schedule.scheduleStatus)) {
            return errorResponse(res, 'Schedule not yet available for review', 403);
          }
        }
      }
          //fix end
      
      // 👇 NEW: Fetch the term and attach the deadlines
      const termData = await AcademicTerm.findOne({ name: schedule.term });
      
      // Convert to object to inject the fields
      const responseData = schedule.toObject ? schedule.toObject() : schedule;
      
      return successResponse(res, {
        ...responseData,
        scheduleSwapDeadline: termData?.scheduleSwapDeadline,
        advisingDeadline: termData?.advisingDeadline
      }, 'Fetched weekly schedule');
    } catch (e) { next(e); }
  };
  // ====================
  // Req. 32 — registered courses + credit hours
  // ====================
  exports.getRegisteredCourses = async (req, res, next) => {
    try {
      const student = await Student.findOne({ studentId: req.params.studentId });
      if (!student) return errorResponse(res, 'Student not found', 404);

      //fix will add this to match the reqs strictly — spec actors are only Normal/Advising Student
      const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
      if (!isOwner) return errorResponse(res, 'Forbidden', 403);
      //fix end

      const sched = await ProcessedSchedule
        .findOne({ student: student._id })
        .sort({ updatedAt: -1 });
      if (!sched) return successResponse(res, { courses: [], totalCreditHours: 0 }, 'No schedule');

      // //fix — this is why you'd get 6 instead of 18 after fixing the 403:
      //         template slots store "Math103" / "ELCT201" (no space, mixed case)
      //         but the catalogue stores "MATH 103" / "ELCT 201".
      //         Normalize both sides so the join actually matches.
      const normalize = c => (c || '').replace(/\s+/g, '').toUpperCase();

      const codes = [...new Set(sched.slots.map(s => s.courseCode))];
      const allCourses = await Course.find({}).select('courseCode courseName creditHours');
      const byNorm = Object.fromEntries(allCourses.map(c => [normalize(c.courseCode), c]));

      let total = 0;
      const courses = codes.map(code => {
        const c = byNorm[normalize(code)];
        const ch = c?.creditHours || 0;
        total += ch;
        return {
          courseCode: c?.courseCode || code,
          courseName: c?.courseName || '',
          creditHours: ch,
        };
      });
      // //fix ends here
      return successResponse(res, { courses, totalCreditHours: total }, 'Fetched registered courses');
    } catch (e) { next(e); }
  };
  // ====================
  // Req. 33 — course slot details
  // ====================
  exports.getCourseSlots = async (req, res, next) => {
    try {
      const student = await Student.findOne({ studentId: req.params.studentId });
      if (!student) return errorResponse(res, 'Student not found', 404);

      //fix will add this to match the reqs strictly — spec actors are only Normal/Advising Student
      if (req.user.role !== 'STUDENT') {
        return errorResponse(res, 'Forbidden', 403);
      }
      const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
      if (!isOwner) return errorResponse(res, 'Forbidden', 403);
      //fix end


      const sched = await ProcessedSchedule
        .findOne({ student: student._id })
        .sort({ updatedAt: -1 });
      if (!sched) return errorResponse(res, 'No schedule', 404);

      const normalize = c => (c || '').replace(/\s+/g, '').toUpperCase();
      const target = normalize(req.params.courseCode);
      const slots = sched.slots.filter(s => normalize(s.courseCode) === target);
      return successResponse(res, { courseCode: req.params.courseCode, slots }, 'Fetched course slots');
    } catch (e) { next(e); }
  };

  // ====================
  // Req. 34 — eligible swap groups
  // ====================
  exports.getSwapEligibleGroups = async (req, res, next) => {
    try {
      if (req.user.role !== 'STUDENT') {
        return errorResponse(res, 'Normal students only', 403);
      }

      const student = await Student.findOne({
        studentId: req.params.studentId,
        studentType: 'NORMAL',
      });

      if (!student) return errorResponse(res, 'Student not found', 404);

      const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
      if (!isOwner) return errorResponse(res, 'Forbidden', 403);

      const mySched = await ProcessedSchedule
        .findOne({ student: student._id, scheduleStatus: 'Processed' })
        .sort({ updatedAt: -1 });
      if (!mySched) return errorResponse(res, 'No processed schedule', 404);

      const mySet = [...new Set(mySched.slots.map(s => s.courseCode))].sort().join('|');

      const candidates = await ScheduleTemplate.find({
        term: mySched.term,
        studyGroup: { $ne: mySched.studyGroup },
      });

      const eligible = candidates
        .filter(t => [...new Set(t.slots.map(s => s.courseCode))].sort().join('|') === mySet)
        .map(t => ({ groupNumber: t.studyGroup, schedule: t.slots }));

      return successResponse(res, eligible, 'Fetched eligible groups');
    } catch (e) { next(e); }
  };
  // Replace the existing getNormalStudentsForAssign with this:
  exports.getNormalStudentsForAssign = async (req, res, next) => {
    try {
      const students = await Student.find({ studentType: 'NORMAL' })
        .populate('user', 'fullName email')
        .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } }); // Added advisor populate
      
      const schedules = await ProcessedSchedule.find({});
      const scheduleMap = {};
      schedules.forEach(s => { scheduleMap[s.student.toString()] = s; });

      const result = students.map(st => {
        const schedule = scheduleMap[st._id.toString()];
        return {
          _id: st._id,
          studentId: st.studentId,
          fullName: st.user?.fullName || 'N/A',
          major: st.major,
          semester: st.currentSemester,
          gpa: st.gpa, // Added
          standing: st.academicStanding, // Added
          advisor: st.advisor?.user?.fullName || 'None', // Added
          studyGroup: st.studyGroup,
          isAssigned: !!schedule,
        };
      });

      return successResponse(res, result, 'Fetched students for assignment');
    } catch (e) { next(e); }
  };
  exports.getAvailableGroups = async (req, res, next) => {
    try {
      const { term, major, semester } = req.query;
      const query = {};
      if (term) query.term = term;
      if (major) query.major = major;
      if (semester) query.semester = Number(semester);
      const templates = await ScheduleTemplate.find(query).lean();
      const groups = templates.map(t => ({
        _id: t._id,
        studyGroup: t.studyGroup,
        major: t.major,
        semester: t.semester,
        term: t.term,
        slots: Array.isArray(t.slots) ? t.slots : [],
        label: `Group ${t.studyGroup} (${t.major} Sem ${t.semester}) - ${(t.slots || []).map(s => s.courseCode).filter(Boolean).join(', ')}`
      }));
      return successResponse(res, groups, 'Fetched groups');
    } catch (e) { next(e); }
  };

  //bulking the thing 
  exports.bulkAssignGroup = async (req, res, next) => {
    try {
      const { studyGroup, term, limit = 30, major, semester } = req.body;
      
      // 1. Find the template using ONLY the group and term (safest way)
      // Using $or to match whether the DB stores it as a String "1" or Number 1
      const tpl = await ScheduleTemplate.findOne({ 
        term,
        $or: [
          { studyGroup: studyGroup },
          { studyGroup: Number(studyGroup) }
        ]
      });

      if (!tpl) return errorResponse(res, 'No template found for that group/term', 404);

      // 2. Find the students
      const query = { studentType: 'NORMAL' };
      // Case-insensitive match for major (so 'cs' matches 'CS')
      if (major) query.major = { $regex: new RegExp(`^${major}$`, 'i') }; 
      // Ensure semester is a number
      if (semester) query.currentSemester = Number(semester);

      const students = await Student.find(query).limit(Number(limit));

      if (students.length === 0) {
        return errorResponse(res, 'No students found matching criteria', 404);
      }

      // 3. Loop and assign
      for (const student of students) {
        student.studyGroup = studyGroup;
        student.workflowStatus = 'Schedule Assigned';
        student.blockingStep = 'None'; 
        await student.save();

        await ProcessedSchedule.findOneAndUpdate(
          { student: student._id, term },
          {
            $set: {
              studyGroup,
              slots: tpl.slots, // Includes Lecture, Tutorial, and Lab
              scheduleStatus: 'Processed',
            },
          },
          { upsert: true, new: true }
        );
        for (const slot of tpl.slots) {
          if (slot.slotId) { // 👈 USE slotId
            await CourseSlot.updateOne(
              { _id: slot.slotId }, // 👈 USE slotId
              { $inc: { assignedCount: 1 } }
            );
          }
        }

        // Requirement 123 — Automatically record schedule processing in ActivityLog
        const staffUserId = req.user?.id || req.user?._id;
        if (staffUserId) {
          const ActivityLog = require('../models/ActivityLog');
          await ActivityLog.create({
            studentId: student._id,
            action: 'PROCESSED',
            scheduleVersion: 1,
            userId: staffUserId,
            actionDate: new Date(),
            scheduleSnapshot: {
              term,
              studyGroup: String(studyGroup),
              slots: tpl.slots || [],
            },
          });
        }
      } // 👈 Closes the `for (const student of students)` loop

      return successResponse(
        res,
        { assignedCount: students.length, group: studyGroup },
        `Successfully assigned ${students.length} students to Group ${studyGroup}`
      );
    } catch (e) { next(e); }
  };

  // ====================
  // Advising Student Accepts Schedule Review -> Transitions to Ready to Process (Reqs 80, 81)
  // ====================
  exports.acceptAdvisingSchedule = async (req, res, next) => {
    try {
      const SlotChangeRequest = require('../models/SlotChangeRequest');
      const student = await Student.findOne({ studentId: req.params.studentId });
      if (!student) return errorResponse(res, 'Student not found', 404);

      const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
      if (!isOwner) return errorResponse(res, 'Forbidden', 403);

      const pendingCount = await SlotChangeRequest.countDocuments({
        student: student._id,
        status: 'Pending',
      });
      if (pendingCount > 0) {
        return errorResponse(
          res,
          'Cannot accept schedule while you have pending slot-change requests. Please wait for a decision or withdraw your pending request first.',
          400
        );
      }

      const schedule = await ProcessedSchedule.findOne({ student: student._id }).sort({ updatedAt: -1 });
      if (!schedule || schedule.scheduleStatus !== 'Ready for Student Review') {
        return errorResponse(res, 'Schedule is not currently awaiting student review', 400);
      }

      schedule.scheduleStatus = 'Ready to Process';
      await schedule.save();

      student.workflowStatus = 'Ready to Process';
      student.blockingStep = 'Ready for advisor/coordinator processing';
      await student.save();

      return successResponse(
        res,
        { schedule, workflowStatus: student.workflowStatus },
        'Schedule accepted and marked Ready to Process'
      );
    } catch (e) {
      next(e);
    }
  };

  // ====================
  // Req. 121 — advising deadline reminders (mail + notification)
  // ====================
  // Reminds the assigned advisor / coordinators before the advising deadline for
  // assigned schedules that remain open. The scheduler calls the service directly;
  // these routes expose manual re-runs for coordinators / administrators.
  exports.evaluateAdvisingReminders = async (req, res, next) => {
    try {
      const body = req.body || {};
      const dryRun = body.dryRun === true || body.dryRun === 'true';
      const now = new Date();

      let summary;
      if (body.termId || body.term) {
        const resolved = await advisingReminderService.resolveTerm({
          termId: body.termId,
          termName: body.term,
        });
        if (resolved.badRequest) return errorResponse(res, resolved.badRequest, 400);
        if (!resolved.term) {
          return errorResponse(res, 'Academic term not found. Create it first or pass a valid term/termId.', 404);
        }
        summary = await advisingReminderService.evaluateTerm({
          term: resolved.term,
          dryRun,
          now,
        });
      } else {
        summary = await advisingReminderService.runDueReminders({ now, dryRun });
      }

      return successResponse(
        res,
        summary,
        dryRun ? 'Advising deadline reminder evaluation dry-run completed' : 'Advising deadline reminders evaluated'
      );
    } catch (e) {
      next(e);
    }
  };