const mongoose = require('mongoose');
//advisorSummerController
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const SummerRegistration = require('../models/SummerRegistration');
const CourseSlot = require('../models/CourseSlot');                
const ProcessedSchedule = require('../models/ProcessedSchedule'); 
const GraduationPlan = require('../models/GraduationPlan');      
const AcademicTerm = require('../models/AcademicTerm');
const VotingRound = require('../models/VotingRound');
const notificationService = require('../services/notificationService');
const emailService = require('../services/emailService');     
const CourseOffering = require('../models/CourseOffering');    
const Notification = require('../models/Notification');   


const { successResponse, errorResponse } = require('../utils/response');
let reminderInterval = null;

// Resolve the logged-in advisor from the authenticated User.
const findCurrentAdvisor = async (userId) => {
  return Advisor.findOne({ user: userId });
};

// Shared guard: returns { advisor, student } or sends an error and returns null.
const loadOwnedStudent = async (req, res) => {
  const advisor = await findCurrentAdvisor(req.user.id);

  if (!advisor) {
    errorResponse(res, 'Advisor profile not found', 403);
    return null;
  }

  const { studentId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    errorResponse(res, 'Invalid student ID', 400);
    return null;
  }

  const student = await Student.findById(studentId).populate('user', 'fullName  email');

  if (!student) {
    errorResponse(res, 'Student not found', 404);
    return null;
  }

  if (!student.advisor || !student.advisor.equals(advisor._id)) {
    errorResponse(res, 'This student is not assigned to you', 403);
    return null;
  }

  if (student.studentType !== 'ADVISING') {
    errorResponse(res, 'Only advising students have Summer registrations', 403);
    return null;
  }

  return { advisor, student };
};
  // ============================================
  // GET /api/advisor/students
  // The selection table: every advising student assigned to this advisor,
  // with a count of that student's PAID Summer registrations.
  // ============================================
  exports.listMyStudents = async (req, res, next) => {
    try {
      const advisor = await findCurrentAdvisor(req.user.id);

      if (!advisor) {
        return errorResponse(res, "Advisor profile not found", 403);
      }

      const students = await Student.find({
        advisor: advisor._id,
        studentType: "ADVISING",
      })
        .populate("user", "fullName  email")
        .select("studentId major currentSemester user")
        .sort({ studentId: 1 })
        .lean();

      if (students.length === 0) {
        return successResponse(res, [], "No advising students assigned");
      }

      // Single aggregate: paid-Summer registration counts per student.
      const counts = await SummerRegistration.aggregate([
        {
          $match: {
            student: { $in: students.map((s) => s._id) },
            status: "Paid",
          },
        },
        {
          $lookup: {
            from: "courseofferings",
            localField: "courseOffering",
            foreignField: "_id",
            as: "offering",
          },
        },
        { $unwind: "$offering" },
        {
          $lookup: {
            from: "academicterms",
            localField: "offering.term",
            foreignField: "_id",
            as: "term",
          },
        },
        { $unwind: "$term" },
        { $match: { "term.termType": "SUMMER" } },
        { $group: { _id: "$student", count: { $sum: 1 } } },
      ]);

      const countByStudent = counts.reduce((acc, row) => {
        acc[row._id.toString()] = row.count;
        return acc;
      }, {});

      const rows = students.map((student) => ({
        _id: student._id,
        studentId: student.studentId,
        major: student.major,
        currentSemester: student.currentSemester,
        name: student.user?.fullName  || null,
        email: student.user?.email || null,
        summerRegistrationCount: countByStudent[student._id.toString()] || 0,
      }));

      return successResponse(res, rows, "Advising students fetched");
    } catch (e) {
      next(e);
    }
  };

  // ============================================
  // GET /api/advisor/student/:studentId/summer-registrations
  // One student's PAID Summer registrations (term.termType === 'SUMMER').
  // ============================================
  exports.getStudentSummerRegistrations = async (req, res, next) => {
    try {
      const guard = await loadOwnedStudent(req, res);
      if (!guard) return; // response already sent

      const { student } = guard;

      const registrations = await SummerRegistration.aggregate([
        {
          $match: {
            student: student._id,
            status: "Paid",
          },
        },
        {
          $lookup: {
            from: "courseofferings",
            localField: "courseOffering",
            foreignField: "_id",
            as: "offering",
          },
        },
        { $unwind: "$offering" },
        {
          $lookup: {
            from: "academicterms",
            localField: "offering.term",
            foreignField: "_id",
            as: "term",
          },
        },
        { $unwind: "$term" },
        // Summer gate — source of truth is termType.
        { $match: { "term.termType": "SUMMER" } },
        {
          $lookup: {
            from: "courses",
            localField: "offering.course",
            foreignField: "_id",
            as: "course",
          },
        },
        { $unwind: "$course" },
        { $sort: { "course.courseCode": 1 } },
        {
          $project: {
            _id: 0,
            registrationId: "$_id",
            status: 1,
            paidAt: 1,
            paymentMethod: 1,
            paymentDeadline: 1,
            courseOfferingId: "$offering._id",
            slotId: "$slotId",
            courseCode: "$course.courseCode",
            courseName: "$course.courseName",
            creditHours: "$course.creditHours",
            termId: "$term._id",
            termName: "$term.name",
            termType: "$term.termType",
          },
        },
      ]);

      const totalCreditHours = registrations.reduce(
        (sum, row) => sum + (Number(row.creditHours) || 0),
        0,
      );

      return successResponse(
        res,
        {
          student: {
            _id: student._id,
            studentId: student.studentId,
            major: student.major,
            currentSemester: student.currentSemester,
            name: student.user?.fullName  || null,
            email: student.user?.email || null,
          },
          count: registrations.length,
          totalCreditHours,
          registrations,
        },
        "Summer registrations fetched",
      );
    } catch (e) {
      next(e);
    }
  }; 

  // ============================================
// POST /api/advisor-summer/student/:studentId/generate-schedule
// Generates the official ProcessedSchedule for a student's paid Summer courses.
// ============================================
exports.generateSummerSchedule = async (req, res, next) => {
  try {
    const guard = await loadOwnedStudent(req, res);
    if (!guard) return; // response already sent

    const { student } = guard;
    const { term } = req.body;

    if (!term) {
      return errorResponse(res, 'A valid Summer term is required in the body', 400);
    }

    // 1. Verify the term is actually a Summer term
    const academicTerm = await AcademicTerm.findOne({ name: term, termType: 'SUMMER' });
    if (!academicTerm) {
      return errorResponse(res, 'The provided term is not a valid Summer term', 400);
    }

    // 2. Fetch the student's Paid Summer Registrations
    const registrations = await SummerRegistration.find({
      student: student._id,
      status: 'Paid',
    }).populate({
      path: 'courseOffering',
      populate: [
        { path: 'course', select: 'courseCode courseName' },
        { path: 'term', select: 'termType name' }
      ]
    });

    // Filter to only those belonging to this specific Summer term
    const validRegistrations = registrations.filter(
      (reg) => reg.courseOffering?.term?.termType === 'SUMMER' && reg.courseOffering?.term?.name === term
    );

    if (validRegistrations.length === 0) {
      return errorResponse(res, 'No paid Summer registrations found for this term', 400);
    }

    // 3. Validate against the Graduation Plan
    const gradPlan = await GraduationPlan.findOne({ student: student._id, status: 'ACCEPTED' }); // or just find the latest
    if (gradPlan) {
      const plannedSummerTerm = gradPlan.plannedTerms.find(
        (t) => t.termSeason === 'SUMMER' && t.termName === term
      );
      
      if (plannedSummerTerm) {
        const plannedCourseIds = plannedSummerTerm.courses.map((c) => c.course.toString());
        for (const reg of validRegistrations) {
          const courseId = reg.courseOffering.course._id.toString();
          if (!plannedCourseIds.includes(courseId)) {
            return errorResponse(
              res, 
              `Course ${reg.courseOffering.course.courseCode} is not in the student's Graduation Plan for ${term}`, 
              400
            );
          }
        }
      }
    }

    // 4. Extract the Slot IDs and fetch CourseSlot details
    const slotIds = validRegistrations.map((reg) => reg.slotId).filter(Boolean);
    const courseSlots = await CourseSlot.find({ _id: { $in: slotIds } })
      .populate({
        path: 'offering',
        populate: { path: 'course', select: 'courseCode courseName' }
      })
      .lean();

    // 5. Build the ProcessedSchedule Slots array
    const processedSlots = courseSlots.map((slot) => {
      const course = slot.offering?.course || {};
      return {
        slotId: slot._id.toString(),
        courseCode: course.courseCode,
        courseName: course.courseName,
        componentType: slot.type,
        groupNumber: slot.groupNumber?.toString() || 'N/A',
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        instructor: slot.instructor || slot.offering?.instructors?.[0] || 'TBA',
      };
    });

    // 6. Check for Clashes against existing Fall/Spring ProcessedSchedules
    const existingSchedule = await ProcessedSchedule.findOne({
      student: student._id,
      term: { $ne: term }, // Look at non-summer terms
      status: 'ACTIVE'
    }).sort({ createdAt: -1 });

    if (existingSchedule && existingSchedule.slots) {
      const timeToMins = (t) => {
        const [h, m] = String(t).split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
      };

      for (const newSlot of processedSlots) {
        for (const oldSlot of existingSchedule.slots) {
          if (newSlot.day === oldSlot.day) {
            const newStart = timeToMins(newSlot.startTime);
            const newEnd = timeToMins(newSlot.endTime);
            const oldStart = timeToMins(oldSlot.startTime);
            const oldEnd = timeToMins(oldSlot.endTime);

            if (newStart < oldEnd && oldStart < newEnd) {
              return errorResponse(
                res, 
                `Timetable clash: ${newSlot.courseCode} (${newSlot.day} ${newSlot.startTime}-${newSlot.endTime}) conflicts with existing schedule in ${existingSchedule.term}`, 
                409
              );
            }
          }
        }
      }
    }

    // 7. Create or Update the ProcessedSchedule
    const processedSchedule = await ProcessedSchedule.findOneAndUpdate(
      { student: student._id, term: term },
      {
        $set: {
          slots: processedSlots,
          scheduleStatus: 'Processed',
          status: 'ACTIVE',
        },
        $setOnInsert: {
          version: 1,
        }
      },
      { upsert: true, new: true }
    );

    return successResponse(
      res, 
      processedSchedule, 
      'Official Summer schedule generated successfully', 
      201
    );

  } catch (e) {
    next(e);
  }
};

// ============================================
// BACKGROUND REMINDER JOB (No HTTP req/res)
// ============================================


async function runSummerReminders() {
  const now = new Date();
  const next24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const next25Hours = new Date(now.getTime() + 25 * 60 * 60 * 1000);

// TEMPORARY HARDCODE FOR TESTING
//   const now = new Date('2026-12-05T12:00:00.000Z'); 
//   const next24Hours = new Date('2026-12-05T13:00:00.000Z'); 
//   const next25Hours = new Date('2026-12-06T14:00:00.000Z');  

 // HARDCODE FOR TESTING REGISTRATION REMINDER
//   const now = new Date('2026-12-13T23:30:00.000Z');
//   const next24Hours = new Date('2026-12-14T23:30:00.000Z');
//   const next25Hours = new Date('2026-12-15T00:30:00.000Z');

// HARDCODE FOR TESTING PAYMENT WARNING
    // const now = new Date('2026-12-07T12:00:00.000Z');
    // const next24Hours = new Date('2026-12-08T11:55:00.000Z'); 
    // const next25Hours = new Date('2026-12-08T12:05:00.000Z');

  try {
    // ==========================================
    // STORY 139: Voting Reminders (Uses Model Update)
    // ==========================================
    const endingRounds = await VotingRound.find({
      status: 'Open',
      endDate: { $gt: next24Hours, $lte: next25Hours },
      reminderSentAt: null // Relies on the VotingRound schema update
    });

    for (const round of endingRounds) {
      const students = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' }).populate('user', 'email fullName');
      
      for (const student of students) {
        if (!student.user) continue;
        
        // In-app
        await notificationService.notifyStudent(student._id, {
          type: 'SUMMER_VOTING_REMINDER',
          title: 'Summer Voting Closes Soon',
          message: `Reminder: Voting for ${round.term} closes in 24 hours.`,
          relatedEntity: { kind: 'VotingRound', id: round._id }
        });

        // Email
        if (student.user.email) {
          await emailService.execute({
            template: 'GENERIC_NOTIFICATION',
            email: student.user.email,
            name: student.user.fullName,
            extra: { message: `Voting for ${round.term} closes in 24 hours!` }
          });
        }
      }
      
      // Mark as sent
      round.reminderSentAt = new Date();
      await round.save();
    }

    // ==========================================
    // STORY 140: Registration Reminders (Uses Notification Check)
    // ==========================================
    const endingOfferings = await CourseOffering.find({
      publicationStatus: 'published',
      registrationDeadline: { $gt: next24Hours, $lte: next25Hours },
      // Note: No registrationReminderSentAt check here
    }).populate('course', 'courseCode');

    for (const offering of endingOfferings) {
      // Check if we already sent the reminder for this offering via Notification
      const existingNotice = await Notification.findOne({
        type: 'SUMMER_REGISTRATION_REMINDER',
        'relatedEntity.id': offering._id
      });

      if (existingNotice) continue; // Skip if already sent

      const students = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' }).populate('user', 'email fullName');
      
      for (const student of students) {
        if (!student.user) continue;

        // In-app
        await notificationService.notifyStudent(student._id, {
          type: 'SUMMER_REGISTRATION_REMINDER',
          title: 'Registration Deadline Approaching',
          message: `Reminder: Registration for ${offering.course?.courseCode} closes in 24 hours.`,
          relatedEntity: { kind: 'CourseOffering', id: offering._id }
        });

        // Email
        if (student.user.email) {
          await emailService.execute({
            template: 'GENERIC_NOTIFICATION',
            email: student.user.email,
            name: student.user.fullName,
            extra: { message: `Registration for ${offering.course?.courseCode} closes in 24 hours!` }
          });
        }
      }
    } 
    
    // ==========================================
    // STORY: Payment Deadline Warning (24 hours before)
    // ==========================================
    const endingPayments = await SummerRegistration.find({
      status: 'Pending_Payment',
      paymentDeadline: { $gt: next24Hours, $lte: next25Hours },
    }).populate({
      path: 'student',
      populate: { path: 'user', select: 'email fullName' }
    }).populate({
      path: 'courseOffering',
      populate: { path: 'course', select: 'courseCode' }
    });

    for (const reg of endingPayments) {
      const student = reg.student;
      if (!student || !student.user) continue;

      // Check if we already sent this warning using the Notification collection
      const existingWarning = await Notification.findOne({
        type: 'SUMMER_PAYMENT_WARNING',
        'relatedEntity.id': reg._id
      });
      if (existingWarning) continue; // Skip if already warned

      const courseCode = reg.courseOffering?.course?.courseCode || 'Summer Course';

      // 1. In-app
      await notificationService.notifyStudent(student._id, {
        type: 'SUMMER_PAYMENT_WARNING',
        title: 'Payment Deadline Approaching',
        message: `Warning: Your seat for ${courseCode} will be released in 24 hours if payment is not completed.`,
        relatedEntity: { kind: 'SummerRegistration', id: reg._id }
      });

      // 2. Email
      if (student.user.email) {
        await emailService.execute({
          template: 'GENERIC_NOTIFICATION',
          email: student.user.email,
          name: student.user.fullName,
          extra: { message: `WARNING: Your seat for ${courseCode} will be released in 24 hours if you don't pay!` }
        });
      }
    }
  } catch (err) {
    console.error('[Summer Cron Error]', err.message);
  }
}

// This is the function you export to server.js
exports.startSummerScheduler = () => {
  if (process.env.NODE_ENV === 'test') return;
  if (reminderInterval) return;

  // Run every 1 hour
  reminderInterval = setInterval(runSummerReminders, 60 * 60 * 1000);
  reminderInterval.unref(); // Don't keep the process alive just for this timer
  
  // Run immediately on boot (optional, but good for testing)
  runSummerReminders();

  console.log('[Summer Cron] Summer reminders job registered');
};
