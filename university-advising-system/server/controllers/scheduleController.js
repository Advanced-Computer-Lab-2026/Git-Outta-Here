const ProcessedSchedule = require('../models/ProcessedSchedule');
const ScheduleTemplate  = require('../models/ScheduleTemplate');
const Course            = require('../models/Course');
const User              = require('../models/User');
const { successResponse, errorResponse } = require('../utils/responseUtils');
// Req. 30 — Assign/reassign a normal student to a standard schedule group

const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Schedule retrieval, generation, and validation
exports.getAll = async (req, res, next) => {
  try {
    return successResponse(res, [], 'Fetched successfully');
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

exports.assignGroup = async (req, res, next) => {
  try {
    const { studentId, studyGroup, term } = req.body;
    if (!studentId || !studyGroup || !term)
      return errorResponse(res, 'studentId, studyGroup, term required', 400);

    const student = await User.findOne({ studentId, studentType: 'normal' });
    if (!student) return errorResponse(res, 'Normal student not found', 404);

    const tpl = await ScheduleTemplate.findOne({
      major: student.major,
      semester: student.currentSemester,
      studyGroup,
      term,
    });
    if (!tpl) return errorResponse(res, 'No template for that major/semester/group/term', 404);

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
    const student = await User.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = me.id && me.id.toString() === student._id.toString();
    const isStaff = ['advisor','coordinator','administrator'].includes(me.role);
    if (!isOwner && !isStaff) return errorResponse(res, 'Forbidden', 403);

    const schedule = await ProcessedSchedule
      .findOne({ student: student._id })
      .sort({ updatedAt: -1 });
    if (!schedule) return errorResponse(res, 'No schedule', 404);

    if (isOwner && !isStaff) {
      const isAdvising = student.studentType === 'advising';
      if (isAdvising && !['Ready for Student Review','Processed'].includes(schedule.scheduleStatus))
        return errorResponse(res, 'Schedule not yet available for review', 403);
    }

    return successResponse(res, schedule, 'Fetched weekly schedule');
  } catch (e) { next(e); }
};

// ====================
// Req. 32 — registered courses + credit hours
// ====================
exports.getRegisteredCourses = async (req, res, next) => {
  try {
    const student = await User.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = req.user.id && req.user.id.toString() === student._id.toString();
    const isStaff = ['advisor','coordinator','administrator'].includes(req.user.role);
    if (!isOwner && !isStaff) return errorResponse(res, 'Forbidden', 403);

    const sched = await ProcessedSchedule
      .findOne({ student: student._id })
      .sort({ updatedAt: -1 });
    if (!sched) return successResponse(res, { courses: [], totalCreditHours: 0 }, 'No schedule');

    const codes = [...new Set(sched.slots.map(s => s.courseCode))];
    const catalog = await Course.find({ courseCode: { $in: codes } });
    const map = Object.fromEntries(catalog.map(c => [c.courseCode, c]));

    let total = 0;
    const courses = codes.map(code => {
      const ch = map[code]?.creditHours || 0;
      total += ch;
      return {
        courseCode: code,
        courseName: map[code]?.courseName || '',
        creditHours: ch,
      };
    });

    return successResponse(res, { courses, totalCreditHours: total }, 'Fetched registered courses');
  } catch (e) { next(e); }
};
// ====================
// Req. 33 — course slot details
// ====================
exports.getCourseSlots = async (req, res, next) => {
  try {
    const student = await User.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = req.user.id && req.user.id.toString() === student._id.toString();
    const isStaff = ['advisor','coordinator','administrator'].includes(req.user.role);
    if (!isOwner && !isStaff) return errorResponse(res, 'Forbidden', 403);

    const sched = await ProcessedSchedule
      .findOne({ student: student._id })
      .sort({ updatedAt: -1 });
    if (!sched) return errorResponse(res, 'No schedule', 404);

    const slots = sched.slots.filter(s => s.courseCode === req.params.courseCode);
    return successResponse(res, { courseCode: req.params.courseCode, slots }, 'Fetched course slots');
  } catch (e) { next(e); }
};

// ====================
// Req. 34 — eligible swap groups
// ====================
exports.getSwapEligibleGroups = async (req, res, next) => {
  try {
    if (req.user.role !== 'student' && req.user.role !== 'normalStudent')
      return errorResponse(res, 'Normal students only', 403);

    const student = await User.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = req.user.id && req.user.id.toString() === student._id.toString();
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
