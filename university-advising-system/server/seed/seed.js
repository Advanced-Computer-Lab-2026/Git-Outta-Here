// Requirements: none — database seeding

const dns = require('dns');
const net = require('net');
if (dns.setDefaultResultOrder) dns.setDefaultResultOrder('ipv4first');
if (net.setDefaultAutoSelectFamily) net.setDefaultAutoSelectFamily(false);

const mongoose = require('mongoose');
const config = require('../config/env');
const { hashPassword } = require('../utils/password');

const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const Course = require('../models/Course');
const AcademicRecord = require('../models/AcademicRecord');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');
const RegisteredStaff = require('../models/RegisteredStaff');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const DraftSchedule = require('../models/DraftSchedule');
const ActivityLog = require('../models/ActivityLog');
const ScheduleTemplate = require('../models/ScheduleTemplate');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Payment = require('../models/Payment');
const DeferredCharge = require('../models/DeferredCharge');
const SwapRequest = require('../models/SwapRequest');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const SchedulingPreference = require('../models/SchedulingPreference');
const Wallet = require('../models/Wallet');
const Notification = require('../models/Notification');
const WalletTransaction = require('../models/WalletTransaction');
const GraduationPlan = require('../models/GraduationPlan');
const OfficeHourSlot = require('../models/OfficeHourSlot');
const Meeting = require('../models/Meeting');
const ExitExamRequest = require('../models/ExitExamRequest');
const AdvisorRating = require('../models/AdvisorRating');
const AdvisorFeedback = require('../models/AdvisorFeedback');
const CoordinatorMeeting = require('../models/CoordinatorMeeting');
const FoodOutlet = require('../models/FoodOutlet');
const FoodOrder = require('../models/FoodOrder');

const courses = require('./data/course.json');
const advisors = require('./data/advisors.json');
const advisingStudents = require('./data/advisingStudents.json');
const normalStudents = require('./data/normalStudents.json');
const administratorData = require('./data/administrator.json');
const coordinatorData = require('./data/coordinator.json');
const registeredStaffData = require('./data/registeredStaff.json');
const academicTermData = require('./data/academicTerm.json');
const courseOfferingData = require('./data/courseOffering.json');
const courseSlotData = require('./data/courseSlot.json');
const extraHoursData = require('./data/extraHours.json');
const studentSchedulesData = require('./data/studentSchedules.json');
const { buildSlotIndex, linkSlots } = require('../utils/slotLinking');
const { requiredSlotCounts } = require('../utils/slotRequirements');
const schedulingPreferencesData = require('./data/schedulingPreferences.json');
const transcriptData = require('./data/transcripts.json');
const graduationPlansData = require('./data/graduationPlans.json');
const exitExamRequestsData = require('./data/exitExamRequests.json');
const walletsData = require('./data/wallets.json');
const notificationsData = require('./data/notifications.json');
const swapRequestsData = require('./data/swapRequests.json');
const activityHistoryData = require('./data/activityHistory.json');
const advisingSchedulesData = require('./data/advisingSchedules.json');
const slotChangeRequestsData = require('./data/slotChangeRequests.json');
const removalRequestsData = require('./data/removalRequests.json');
const officeHoursData = require('./data/officeHours.json');
const { localToUtc } = require('../services/calendarService');
const advisorFeedbackData = require('./data/advisorFeedback.json');
const chefsData = require('./data/chefs.json');
const foodOutletsData = require('./data/foodOutlets.json');
const foodOrdersData = require('./data/foodOrders.json');
const { refreshWorkflowStatus } = require('../services/advisingService');

const MONGO_URI = config.MONGO_URI;

async function clearDatabase() {
  if (config.NODE_ENV === 'production') {
    throw new Error('Refusing to clear database in production');
  }
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
  console.log(`Cleared ${collections.length} collection(s)`);
  // deleteMany keeps old indexes; drop the old one-slot-per-group unique index so groups can hold several slots.
  await CourseSlot.syncIndexes();
}

/**
 * 0. Registered Staff
 */
async function seedRegisteredStaff() {
  const cleaned = registeredStaffData.map(({ _id, ...rest }) => rest);
  const inserted = await RegisteredStaff.insertMany(cleaned);
  console.log(`Inserted ${inserted.length} registered staff`);
  const staffMap = {};
  inserted.forEach((s) => {
    staffMap[s.email.toLowerCase()] = s._id;
  });
  return staffMap;
}

/**
 * 1. Courses
 */
async function seedCourses() {
  const cleaned = courses.map(({ _id, ...rest }) => rest);
  const inserted = await Course.insertMany(cleaned);
  console.log(`Inserted ${inserted.length} courses`);
}

/**
 * 2. Advisors
 */
async function seedAdvisors(staffMap) {
  const userPayloads = await Promise.all(
    advisors.map(async (a) => ({
      fullName: a.name,
      email: a.email.toLowerCase(),
      password: await hashPassword(a.password),
      role: a.role,
      status: a.status,
      registeredStaff: staffMap[a.email.toLowerCase()] || null,
    }))
  );
  const users = await User.insertMany(userPayloads);
  console.log(`Inserted ${users.length} advisor users`);

  const advisorDocs = await Advisor.insertMany(
    users.map((u) => ({ user: u._id, status: 'ACTIVE' }))
  );
  console.log(`Inserted ${advisorDocs.length} advisors`);

  const advisorMap = {};
  users.forEach((u, i) => {
    advisorMap[u.email] = advisorDocs[i]._id;
  });
  return advisorMap;
}

/**
 * 3. Academic Terms
 */
// The ACTIVE term's dates are relative to the day the seed runs, so deadline-dependent
// actions (advising, swaps, preferences) are open for anyone testing by hand.
function activeTermDates(now = new Date()) {
  const day = 24 * 60 * 60 * 1000;
  const endOfDay = (offsetDays) => {
    const d = new Date(now.getTime() + offsetDays * day);
    d.setUTCHours(23, 59, 59, 0);
    return d;
  };
  const startOfDay = (offsetDays) => {
    const d = new Date(now.getTime() + offsetDays * day);
    d.setUTCHours(0, 0, 0, 0);
    return d;
  };
  return {
    termStart: startOfDay(-60),
    teachingStart: startOfDay(-60),
    teachingEnd: startOfDay(45),
    termEnd: startOfDay(60),
    advisingDeadline: endOfDay(6), // inside the 7-day reminder window, so the Req. 121 reminder can be demonstrated
    scheduleSwapDeadline: endOfDay(30),
  };
}

async function seedAcademicTerm() {
  const termPayloads = academicTermData.map((t) => ({
    _id: new mongoose.Types.ObjectId(t._id),
    name: t.name,
    status: t.status,
    termStart: new Date(t.termStart),
    termEnd: new Date(t.termEnd),
    teachingStart: new Date(t.teachingStart),
    teachingEnd: new Date(t.teachingEnd),
    advisingDeadline: new Date(t.advisingDeadline),
    scheduleSwapDeadline: new Date(t.scheduleSwapDeadline),
    // Req. 129 — the Summer term carries its credit-hour limit and voting / registration settings.
    ...(t.termType && { termType: t.termType, maxSummerCreditHours: t.maxSummerCreditHours, summer: t.summer }),
    ...(t.status === 'ACTIVE' ? activeTermDates() : {}),
  }));

  const terms = await AcademicTerm.insertMany(termPayloads);
  console.log(`Inserted ${terms.length} academic term(s)`);

  const termMap = {};
  academicTermData.forEach((t, i) => {
    termMap[t._id] = terms[i]._id;
  });
  return termMap;
}

/**
 * 4. Advising Students
 */
async function seedAdvisingStudents(advisorMap) {
  const userPayloads = await Promise.all(
    advisingStudents.map(async (s) => ({
      fullName: s.fullName,
      email: s.email.toLowerCase(),
      password: await hashPassword(s.password),
      role: s.role,
      status: s.status,
    }))
  );
  const users = await User.insertMany(userPayloads);
  console.log(`Inserted ${users.length} advising-student users`);

  const studentDocs = users.map((u, i) => {
    const s = advisingStudents[i];
    const advisorId = advisorMap[s.advisorEmail.toLowerCase()];
    const assignedAt = advisorId ? new Date() : undefined;
    if (!advisorId) {
      console.warn(`No Advisor found for ${s.advisorEmail}, setting advisor=null`);
    }
    return {
      user: u._id,
      studentId: s.studentId,
      studentType: s.studentType,
      faculty: s.faculty,
      major: s.major,
      currentSemester: s.currentSemester,
      studyGroup: s.studyGroup,
      gpa: s.gpa,
      academicStanding: s.academicStanding,
      academicStandingHistory: s.academicStandingHistory || [],
      enrollmentStatus: s.enrollmentStatus,
      advisor: advisorId || null,
      currentAdvisorAssignedAt: assignedAt,
      workflowStatus: s.workflowStatus || 'Not Started',
      blockingStep: s.blockingStep || 'Draft not created by advisor',
      statusUpdatedAt: assignedAt || new Date(),
      advisingReason: s.advisingReason,
      updatedAt: assignedAt || new Date(),
    };
  });

  const inserted = await Student.insertMany(studentDocs);
  console.log(`Inserted ${inserted.length} advising students`);
}

/**
 * 5. Normal Students
 */
async function seedNormalStudents() {
  const userPayloads = await Promise.all(
    normalStudents.map(async (s) => ({
      fullName: s.fullName,
      email: s.email.toLowerCase(),
      password: await hashPassword(s.password),
      role: s.role,
      status: s.status,
    }))
  );
  const users = await User.insertMany(userPayloads);
  console.log(`Inserted ${users.length} normal-student users`);

  const studentDocs = users.map((u, i) => {
    const s = normalStudents[i];
    return {
      user: u._id,
      studentId: s.studentId,
      studentType: s.studentType,
      faculty: s.faculty,
      major: s.major,
      currentSemester: s.currentSemester,
      studyGroup: s.studyGroup,
      gpa: s.gpa,
      academicStanding: s.academicStanding,
      enrollmentStatus: s.enrollmentStatus,
      advisor: null,
      workflowStatus: s.workflowStatus || null,
      blockingStep: s.blockingStep || 'None',
      statusUpdatedAt: new Date(),
      updatedAt: new Date(),
    };
  });

  const insertedStudents = await Student.insertMany(studentDocs);
  console.log(`Inserted ${insertedStudents.length} normal students`);

  const schedulePayloads = [];
  const term = await AcademicTerm.findOne({ status: 'ACTIVE' });
  if (!term) {
    console.warn('No active academic term found, skipping automatic schedule seeding');
    return;
  }

  for (let i = 0; i < insertedStudents.length; i++) {
    const student = insertedStudents[i];
    const sData = normalStudents[i];
    if (sData.studyGroup) {
      const tpl = await ScheduleTemplate.findOne({
        major: sData.major,
        semester: sData.currentSemester,
        studyGroup: sData.studyGroup,
        term: term._id,
      });
      if (tpl) {
        schedulePayloads.push({
          student: student._id,
          term: term._id,
          studyGroup: sData.studyGroup,
          slots: tpl.slots,
          scheduleStatus: 'Processed',
        });
      }
    }
  }

  if (schedulePayloads.length > 0) {
    await ProcessedSchedule.insertMany(schedulePayloads);
    console.log(`Created ${schedulePayloads.length} processed schedules for normal students`);
  }
}

/**
 * 6. Transcripts / Academic Records Seeding (advising students only; normal students have no transcript)
 * Deterministic, progression-correct completed history:
 * - Completed per student for semesters < currentSemester with year+season taken
 * - Winter (odd sem) / Spring (even sem); Summer reserved for retakes
 * - Current courses are derived from processed schedules at read time (grades "-")
 */
async function seedTranscripts() {
  const allStudents = await Student.find({ studentType: 'ADVISING' }).populate({ path: 'user', select: 'email' }).lean();
  const allCourses = await Course.find({}).lean();

  const passingGrades = ['A', 'A-', 'B+', 'B', 'B-', 'C+'];
  const recordsToInsert = [];

  const normMajor = (s) => (s && s.major) || 'CS';
  const eligibleFor = (student, sem) => allCourses.filter((c) => {
    if (c.status !== 'ACTIVE') return false;
    if (!(c.major === 'BOTH' || c.major === normMajor(student))) return false;
    if (student.faculty && c.faculty && c.faculty !== student.faculty) return false;
    const rec = Array.isArray(c.recommendedSemester) && c.recommendedSemester.length ? c.recommendedSemester : (c.recommendedSemesters || []);
    if (!rec.map(Number).includes(Number(sem))) return false;
    const seasons = Array.isArray(c.offeringSeason) ? c.offeringSeason : [];
    if (seasons.length === 1 && seasons[0] === 'Summer') return false;
    const expected = Number(sem) % 2 === 1 ? 'Winter' : 'Spring';
    return seasons.length === 0 || seasons.includes(expected) || (seasons.includes('Winter') && seasons.includes('Spring'));
  }).sort((a, b) => String(a.courseCode).localeCompare(String(b.courseCode)));

  const acadYearFor = (currentSem, sem) => {
    const curIdx = Math.floor((Number(currentSem || 1) - 1) / 2);
    const idx = Math.floor((Number(sem) - 1) / 2);
    const start = 2026 - (curIdx - idx); // anchor so currentSem maps near 2026-2027
    return `${start}-${start + 1}`;
  };

  const transcriptMap = new Map();
  (transcriptData || []).forEach((t) => {
    transcriptMap.set(String(t.studentEmail || '').toLowerCase(), t.records);
  });
  const coursesByCode = new Map(allCourses.map((c) => [c.courseCode.trim().toUpperCase(), c]));

  allStudents.forEach((student) => {
    const email = String((student.user && student.user.email) || student.email || '').toLowerCase();
    if (transcriptMap.has(email)) {
      const records = transcriptMap.get(email) || [];
      records.forEach((r) => {
        const course = coursesByCode.get(String(r.courseCode).trim().toUpperCase());
        if (course) {
          recordsToInsert.push({
            student: student._id,
            course: course._id,
            semester: r.semester,
            academicYear: r.academicYear,
            termSeason: r.termSeason,
            status: r.status,
            grade: r.grade,
          });
        }
      });
      return;
    }

    const currentSem = Number(student.currentSemester || 1);
    const passed = new Set();
    const failedQueue = [];
    const keyOf = (courseId, year, season) => `${courseId}_${year}_${season}`;
    const seen = new Set();

    // Completed history for semesters before current
    for (let sem = 1; sem < currentSem; sem++) {
      const year = acadYearFor(currentSem, sem);
      const season = sem % 2 === 1 ? 'WINTER' : 'SPRING';
      const planned = eligibleFor(student, sem).slice(0, 5);
      // include one retake from previous failures in Summer of same/next year when possible
      const toTake = [...planned];

      // deterministic failure cases for consistent histories
      const email = String((student.user && student.user.email) || student.email || '').toLowerCase();
      let forceFailCode = null;
      if (email === 'ahmed.ali@student.guc.edu.eg' && sem === 1) forceFailCode = 'EDPT 201';
      else if (student.academicStanding === 'PROBATION' && sem === 1 && planned[0]) forceFailCode = planned[0].courseCode;

      if (forceFailCode) {
        const forcedCourse = eligibleFor(student, sem).find((c) => c.courseCode === forceFailCode);
        if (forcedCourse && !toTake.some((c) => c.courseCode === forceFailCode)) {
          toTake.push(forcedCourse);
        }
      }

      toTake.forEach((course, idx) => {
        const cKey = keyOf(course._id.toString(), year, season);
        if (seen.has(cKey)) return;
        seen.add(cKey);
        const isFail = forceFailCode && course.courseCode === forceFailCode;
        const grade = isFail ? 'F' : passingGrades[(idx + sem) % passingGrades.length];
        recordsToInsert.push({
          student: student._id,
          course: course._id,
          semester: sem,
          academicYear: year,
          termSeason: season,
          status: 'COMPLETED',
          grade,
        });
        if (isFail) failedQueue.push({ course, failedSem: sem });
        else passed.add(course._id.toString());
      });

      // schedule Summer retakes for failed courses, except those retaken in current term
      while (failedQueue.length) {
        const item = failedQueue.shift();
        const { course } = item;
        if (passed.has(course._id.toString())) continue;
        // Ahmed retakes failed EDPT 201 in current Winter 2026 (semester 3), not as a passed summer retake
        if (email === 'ahmed.ali@student.guc.edu.eg' && course.courseCode === 'EDPT 201') continue;
        const retakeYear = acadYearFor(currentSem, sem);
        const cKey = keyOf(course._id.toString(), retakeYear, 'SUMMER');
        if (seen.has(cKey)) continue;
        seen.add(cKey);
        recordsToInsert.push({
          student: student._id,
          course: course._id,
          semester: sem,
          academicYear: retakeYear,
          termSeason: 'SUMMER',
          status: 'COMPLETED',
          grade: 'C',
        });
        passed.add(course._id.toString());
      }
    }

    // Do not seed CURRENT records: "Current" is read from processed/completed schedule courses.
    // (Processed schedules are seeded separately; API derives current list.)
  });

  if (recordsToInsert.length > 0) {
    await AcademicRecord.insertMany(recordsToInsert);
    console.log(`Inserted ${recordsToInsert.length} deterministic academic records for ${allStudents.length} students`);
  } else {
    console.log('No academic records inserted');
  }
}

/**
 * 7. Administrator & Coordinator
 */
async function seedStaffUsers(staffMap) {
  const allStaff = [...administratorData, ...coordinatorData];
  const userPayloads = await Promise.all(
    allStaff.map(async (s) => ({
      _id: s._id ? new mongoose.Types.ObjectId(s._id) : undefined,
      fullName: s.fullName,
      email: s.email.toLowerCase(),
      password: await hashPassword(s.password),
      role: s.role,
      status: s.status,
      registeredStaff: staffMap[s.email.toLowerCase()] || null,
    }))
  );

  const users = await User.insertMany(userPayloads);
  console.log(`Inserted ${users.length} admin/coordinator user(s)`);

  const adminMap = {};
  administratorData.forEach((a) => {
    const user = users.find((u) => u.email === a.email.toLowerCase());
    if (user) adminMap[a._id] = user._id;
  });
  return adminMap;
}

/**
 * 8. Course Offerings
 */
async function seedCourseOfferings(termMap, adminMap) {
  const allCourses = await Course.find({}, 'courseCode _id').lean();
  const courseCodeMap = {};
  allCourses.forEach((c) => {
    courseCodeMap[c.courseCode] = c._id;
  });

  const offeringPayloads = courseOfferingData
    .map((o) => {
      if (o.courseCode === 'ELCT301') {
        console.warn(`Skipping offering for "${o.courseCode}"`);
        return null;
      }
      const courseId = courseCodeMap[o.courseCode];
      if (!courseId) {
        console.warn(`Course not found for code "${o.courseCode}" – skipping offering`);
        return null;
      }
      return {
        _id: new mongoose.Types.ObjectId(o._id),
        course: courseId,
        term: termMap[o.termId] || new mongoose.Types.ObjectId(o.termId),
        instructors: o.instructors,
        eligibleGroups: o.eligibleGroups,
        publicationStatus: o.publicationStatus,
        createdBy: adminMap[o.createdBy] || new mongoose.Types.ObjectId(o.createdBy),
      };
    })
    .filter(Boolean);

  const offerings = await CourseOffering.insertMany(offeringPayloads);
  console.log(`Inserted ${offerings.length} course offerings`);

  const offeringMap = {};
  offeringPayloads.forEach((p) => {
    offeringMap[p._id.toString()] = p._id;
  });
  return offeringMap;
}

/**
 * 9. Course Slots
 */
async function seedCourseSlots(termMap, offeringMap) {
  const allOfferings = await CourseOffering.find({}).lean();
  const offeringById = new Map(allOfferings.map((o) => [String(o._id), o]));

  const slotPayloads = courseSlotData
    .map((s) => {
      const offeringId = offeringMap[new mongoose.Types.ObjectId(s.offeringId).toString()];
      if (!offeringId) {
        console.warn(`No offering found for offeringId "${s.offeringId}" – skipping slot`);
        return null;
      }
      const offDoc = offeringById.get(String(offeringId));
      const offInstructors = Array.isArray(offDoc?.instructors) ? offDoc.instructors : [];
      const fallbackInstructor = s.type === 'lecture'
        ? (offInstructors[0] || '')
        : (offInstructors[1] || offInstructors[0] || '');

      return {
        offering: offeringId,
        term: termMap[s.termId] || new mongoose.Types.ObjectId(s.termId),
        type: s.type,
        groupNumber: s.groupNumber,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        instructor: s.instructor || fallbackInstructor,
        maxCapacity: s.maxCapacity,
        assignedCount: s.assignedCount || 0,
      };
    })
    .filter(Boolean);

  const slots = await CourseSlot.insertMany(slotPayloads);
  console.log(`Inserted ${slots.length} course slots`);

  // Track occupied (term, day, startTime, room) and (term, day, startTime, instructor)
  const usedRooms = new Set();
  const usedInstructors = new Set();
  for (const sp of slotPayloads) {
    const termKey = String(sp.term);
    usedRooms.add(`${termKey}|${sp.day}|${sp.startTime}|${String(sp.room).toUpperCase()}`);
    const offDoc = offeringById.get(String(sp.offering));
    const instList = sp.instructor ? [sp.instructor] : (offDoc?.instructors || []);
    for (const inst of instList) {
      if (inst) {
        usedInstructors.add(`${termKey}|${sp.day}|${sp.startTime}|${String(inst).toLowerCase()}`);
      }
    }
  }

  // Ensure every published offering, and every offering on a Summer voting list (Req. 130: it must be publishable after
  // voting), has all required component slots seeded without location or instructor overlaps
  const summerTermIds = (await AcademicTerm.find({ termType: 'SUMMER' }).select('_id').lean()).map((t) => t._id);
  const offeringsNeedingSlots = await CourseOffering.find({ $or: [{ publicationStatus: 'published' }, { term: { $in: summerTermIds } }] })
    .populate('course')
    .lean();
  const autoSlots = [];
  const allDays = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
  const stdTimes = [
    { startTime: '08:15', endTime: '09:45' },
    { startTime: '10:00', endTime: '11:30' },
    { startTime: '11:45', endTime: '13:15' },
    { startTime: '13:45', endTime: '15:15' },
    { startTime: '15:45', endTime: '17:15' },
  ];
  const lecRooms = Array.from({ length: 20 }, (_, idx) => `H${idx + 1}`);
  const tutRooms = Array.from({ length: 30 }, (_, idx) => `C5.${201 + idx}`);
  const labRooms = Array.from({ length: 20 }, (_, idx) => `C7.${101 + idx} LAB`);

  function pickConflictFreeSlot(off, type, groupNumber, preferredDayIdx, preferredTimeIdx, roomPool, maxCapacity) {
    const termKey = String(off.term);
    const offInsts = Array.isArray(off.instructors) && off.instructors.length > 0 ? off.instructors : [''];
    const orderedInsts = type === 'lecture'
      ? offInsts
      : [...offInsts.slice(1), offInsts[0]];

    for (let tOffset = 0; tOffset < stdTimes.length; tOffset++) {
      const tSlot = stdTimes[(preferredTimeIdx + tOffset) % stdTimes.length];
      for (let dOffset = 0; dOffset < allDays.length; dOffset++) {
        const day = allDays[(preferredDayIdx + dOffset) % allDays.length];
        for (const inst of orderedInsts) {
          const instKey = `${termKey}|${day}|${tSlot.startTime}|${String(inst).toLowerCase()}`;
          if (inst && usedInstructors.has(instKey)) continue;

          for (const room of roomPool) {
            const roomKey = `${termKey}|${day}|${tSlot.startTime}|${String(room).toUpperCase()}`;
            if (usedRooms.has(roomKey)) continue;

            usedRooms.add(roomKey);
            if (inst) usedInstructors.add(instKey);
            return {
              offering: off._id,
              term: off.term,
              type,
              groupNumber,
              day,
              startTime: tSlot.startTime,
              endTime: tSlot.endTime,
              room,
              instructor: inst || '',
              maxCapacity,
              assignedCount: 0,
            };
          }
        }
      }
    }
    return null;
  }

  for (let i = 0; i < offeringsNeedingSlots.length; i++) {
    const off = offeringsNeedingSlots[i];
    const course = off.course;
    if (!course) continue;
    const existing = await CourseSlot.find({ offering: off._id }).lean();
    const hasLec = existing.some((s) => s.type === 'lecture');
    const hasTut = existing.some((s) => s.type === 'tutorial');
    const hasLab = existing.some((s) => s.type === 'lab');

    // Each group gets one slot per 2 contact hours of a type (a 4-hour tutorial is 2 tutorials per group).
    const perGroup = requiredSlotCounts(course);

    if (perGroup.lecture > 0 && !hasLec) {
      [0, 2].forEach((dayIdx, gIdx) => {
        for (let k = 0; k < perGroup.lecture; k++) {
          const s = pickConflictFreeSlot(off, 'lecture', gIdx + 1, dayIdx + k, (i + k) % stdTimes.length, lecRooms, 250);
          if (s) autoSlots.push(s);
        }
      });
    }
    if (perGroup.tutorial > 0 && !hasTut) {
      [1, 3, 4].forEach((dayIdx, gIdx) => {
        for (let k = 0; k < perGroup.tutorial; k++) {
          const s = pickConflictFreeSlot(off, 'tutorial', gIdx + 1, dayIdx + k, (i + 1 + k) % stdTimes.length, tutRooms, 30);
          if (s) autoSlots.push(s);
        }
      });
    }
    if (perGroup.lab > 0 && !hasLab) {
      [1, 3, 5].forEach((dayIdx, gIdx) => {
        for (let k = 0; k < perGroup.lab; k++) {
          const s = pickConflictFreeSlot(off, 'lab', gIdx + 1, dayIdx + k, (i + 2 + k) % stdTimes.length, labRooms, 25);
          if (s) autoSlots.push(s);
        }
      });
    }
  }

  if (autoSlots.length > 0) {
    await CourseSlot.insertMany(autoSlots);
    console.log(`Auto-seeded ${autoSlots.length} missing course slots`);
  }
}

const daysBefore = (days) => new Date(Date.now() - 86400000 * days);

async function findStudentByEmail(email) {
  const user = await User.findOne({ email: email.toLowerCase() });
  return user ? Student.findOne({ user: user._id }) : null;
}

/**
 * Advising schedules (Req 71-81): each one is a draft holding its seats (courseSlot.json counts them). A schedule that
 * is ready for student review or processed also has the copy the student sees, as the app creates it. A processed one
 * has its history entry (Req 123).
 */
async function seedAdvisingSchedules(slotIndex) {
  const term = 'Winter 2026';
  for (const item of advisingSchedulesData) {
    const student = await findStudentByEmail(item.studentEmail);
    if (!student) throw new Error(`Advising schedule of ${item.studentEmail} has no student`);
    const advisor = student.advisor ? await Advisor.findById(student.advisor).lean() : null;
    const courses = [];
    for (const courseCode of item.courses) {
      const course = await Course.findOne({ courseCode });
      const fromExtraHours = (item.extraHoursCourses || []).includes(courseCode);
      const isMandatory = !fromExtraHours && ![...(item.electiveCourses || []), ...(item.optionalCourses || [])].includes(courseCode);
      courses.push({ course: course._id, courseCode, courseName: course.courseName, creditHours: course.creditHours, isMandatory, fromExtraHours });
    }
    const linked = linkSlots(item.slots, term, slotIndex);
    if (linked.unmatched) throw new Error(`${linked.unmatched} slot(s) of ${item.studentEmail} match no course slot`);
    const ready = item.status === 'Ready for Student Review';
    const processed = item.status === 'Processed';
    const studyGroup = student.studyGroup != null ? String(student.studyGroup) : null;
    await DraftSchedule.create({
      student: student._id,
      term,
      courses,
      slots: linked.slots,
      status: item.status,
      version: 1,
      savedCopy: { courses, slots: linked.slots, savedAt: daysBefore(3), savedBy: advisor?.user || null },
    });
    if (ready || processed) {
      await ProcessedSchedule.create({
        student: student._id,
        term,
        studyGroup,
        slots: item.slots,
        scheduleStatus: item.status,
        status: 'ACTIVE',
        version: 1,
      });
    }
    if (processed) {
      await ActivityLog.create({
        studentId: student._id,
        action: 'PROCESSED',
        scheduleVersion: 1,
        userId: advisor.user,
        actionDate: daysBefore(2),
        scheduleSnapshot: { term, studyGroup, slots: item.slots },
      });
    }
    student.workflowStatus = ready || processed ? item.status : 'Draft';
    student.blockingStep = processed ? 'None' : ready ? 'Waiting on student review' : 'Draft under revision by advisor';
    await student.save();
  }
  console.log(`Inserted ${advisingSchedulesData.length} advising schedules`);
}

/**
 * Schedule activity history beyond the first processing: each entry keeps the schedule as it was, and the processed
 * schedule ends at the latest version, as reopening and processing again leave it.
 */
async function seedActivityHistory() {
  for (const item of activityHistoryData) {
    const student = await findStudentByEmail(item.studentEmail);
    const staff = await User.findOne({ email: item.staffEmail.toLowerCase() });
    const schedule = student ? await ProcessedSchedule.findOne({ student: student._id }) : null;
    if (!schedule || !staff) throw new Error(`History entry of ${item.studentEmail} has no processed schedule or staff member`);
    const { term, studyGroup, slots } = schedule.toObject();
    await ActivityLog.create({
      studentId: student._id,
      action: item.action,
      scheduleVersion: item.scheduleVersion,
      userId: staff._id,
      actionDate: new Date(item.actionDate),
      reopeningReason: item.reopeningReason,
      scheduleSnapshot: { term, studyGroup, slots },
    });
    if (item.scheduleVersion > (schedule.version || 1)) {
      schedule.version = item.scheduleVersion;
      await schedule.save();
    }
  }
  console.log(`Inserted ${activityHistoryData.length} later schedule history entries`);
}

/** Slot-change requests (Req 40-48) on schedules that are ready for student review. */
async function seedSlotChangeRequests() {
  for (const item of slotChangeRequestsData) {
    const student = await findStudentByEmail(item.studentEmail);
    const draft = student ? await DraftSchedule.findOne({ student: student._id, term: 'Winter 2026' }).lean() : null;
    const held = draft?.slots.find((x) => x.courseCode === item.courseCode && x.componentType === item.componentType
      && x.day === item.slot.day && x.startTime === item.slot.startTime);
    if (!held) throw new Error(`Slot-change request of ${item.studentEmail} names a slot that is not in the schedule`);
    const heldSlot = await CourseSlot.findById(held.slotId).lean();
    // An approved request already moved the student: the schedule holds the new slot, previousSlot the one left.
    let previous = null;
    if (item.previousSlot) {
      previous = await CourseSlot.findOne({ offering: heldSlot.offering, type: item.componentType, day: item.previousSlot.day, startTime: item.previousSlot.startTime }).lean();
      if (!previous) throw new Error(`Slot-change request of ${item.studentEmail} names an unknown previous slot`);
    }
    const asked = previous || heldSlot;
    await SlotChangeRequest.create({
      student: student._id,
      courseCode: item.courseCode,
      componentType: item.componentType,
      currentGroup: String(asked.groupNumber),
      slotId: String(asked._id),
      slotDay: asked.day,
      slotStartTime: asked.startTime,
      term: 'Winter 2026',
      preferenceNote: item.preferenceNote,
      status: item.status,
      advisorResponse: item.advisorResponse,
      replacementSlot: previous ? heldSlot._id : undefined,
      previousSlot: previous ? {
        slotId: previous._id,
        offering: previous.offering,
        groupNumber: previous.groupNumber,
        day: previous.day,
        startTime: previous.startTime,
        endTime: previous.endTime,
        room: previous.room,
        maxCapacity: previous.maxCapacity,
        assignedCount: previous.assignedCount,
      } : undefined,
      createdAt: daysBefore(item.daysAgo),
    });
    await refreshWorkflowStatus(student._id);
  }
  console.log(`Inserted ${slotChangeRequestsData.length} slot-change requests`);
}

/** Mandatory-course removal requests (Req 64-69) for students with draft schedules. */
async function seedRemovalRequests() {
  const coordinator = await User.findOne({ role: 'COORDINATOR' });
  for (const item of removalRequestsData) {
    const student = await findStudentByEmail(item.studentEmail);
    const course = await Course.findOne({ courseCode: item.courseCode });
    if (!student?.advisor || !course) throw new Error(`Removal request of ${item.studentEmail} has no student, advisor or course`);
    const decided = item.status !== 'PENDING';
    await MandatoryCourseRemovalRequest.create({
      student: student._id,
      course: course._id,
      advisor: student.advisor,
      reason: item.reason,
      status: item.status,
      responseNote: item.responseNote,
      submittedAt: daysBefore(item.daysAgo),
      respondedAt: decided ? daysBefore(item.daysAgo - 1) : undefined,
      respondedBy: decided ? coordinator?._id : undefined,
      createdAt: daysBefore(item.daysAgo),
    });
    await refreshWorkflowStatus(student._id);
  }
  console.log(`Inserted ${removalRequestsData.length} mandatory-course removal requests`);
}

/**
 * Office hours and meetings (Req. 149-155), dated from the seed run so there is always something upcoming and
 * something past. They are in person only: an online time needs a connected Google Calendar, which cannot be seeded.
 * No office hours fall on a Friday, so such a date moves one day away from today.
 */
async function seedOfficeHours() {
  const timezone = config.UNIVERSITY_TIMEZONE || 'Africa/Cairo';
  const dayFromNow = (days) => {
    const date = new Date(Date.now() + 86400000 * days);
    if (date.getUTCDay() === 5) date.setUTCDate(date.getUTCDate() + (days < 0 ? -1 : 1));
    return date;
  };
  const at = (date, time) => {
    const [hours, minutes] = time.split(':').map(Number);
    return localToUtc(timezone, date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hours, minutes);
  };
  const byEmail = async (email) => {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) throw new Error(`Office hours name an unknown account: ${email}`);
    return user;
  };
  let times = 0;
  let meetings = 0;

  for (const entry of officeHoursData) {
    const host = await byEmail(entry.hostEmail);
    const slotAt = (item, extra = {}) => {
      const day = dayFromNow(item.daysFromNow);
      return {
        host: host._id,
        hostRole: host.role,
        startsAt: at(day, item.start),
        endsAt: at(day, item.end),
        modes: ['in_person'],
        location: entry.location,
        ...extra,
      };
    };
    await OfficeHourSlot.insertMany(entry.open.map((item) => slotAt(item)));
    times += entry.open.length;

    for (const item of entry.meetings) {
      const guest = await byEmail(item.guestEmail);
      const student = guest.role === 'STUDENT' ? await Student.findOne({ user: guest._id }) : null;
      const meetingId = new mongoose.Types.ObjectId();
      const slot = await OfficeHourSlot.create(slotAt(item, { status: 'Booked', meeting: meetingId }));
      const bookedAt = new Date(Math.min(Date.now(), slot.startsAt.getTime()) - 86400000 * 3);
      const dueDate = (days) => new Date(Date.now() + 86400000 * days).toISOString().slice(0, 10);
      await Meeting.create({
        _id: meetingId,
        slot: slot._id,
        host: host._id,
        hostRole: host.role,
        guest: guest._id,
        guestRole: guest.role,
        student: student?._id || null,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        mode: 'in_person',
        location: entry.location,
        reason: item.reason,
        attendance: item.attendance || null,
        notes: item.notes || '',
        followUps: (item.followUps || []).map((f) => ({
          text: f.text, dueDate: dueDate(f.dueInDays), status: f.status, note: f.note || '',
          submittedAt: f.status === 'Under Review' ? bookedAt : null,
        })),
        timeSetAt: bookedAt,
        history: [{ action: 'Booked', by: guest._id, at: bookedAt, detail: 'in person' }],
      });
      times += 1;
      meetings += 1;
    }
  }
  console.log(`Inserted ${times} office hour times and ${meetings} meetings`);
}

/**
 * Advisor ratings and reports (Reqs. 158-165): two terms of ratings (Spring 2026 and Winter 2026), problem reports and Coordinator
 * meetings. Every advisor has 3 or more ratings in both terms except Youssef El-Sherbiny in Winter 2026, so the tables and the
 * graph are full and the fewer-than-3 rule still shows once. Nourhan Ahmed is flagged in both terms and improved after her
 * Spring meeting. A rating or report may name an "advisor" (a former advisor); otherwise it is about the student's current one.
 * Winter 2026 advising schedules get the date they were first sent for review (Req. 163), so Days to send has values.
 */
async function seedAdvisorFeedback() {
  const coordinator = await User.findOne({ role: 'COORDINATOR' });
  const advisorByEmail = async (email) => {
    const user = await User.findOne({ email: email.toLowerCase() });
    return user ? Advisor.findOne({ user: user._id }) : null;
  };
  const aboutAdvisor = async (entry, student) => (entry.advisor ? (await advisorByEmail(entry.advisor))?._id : student?.advisor);
  // Req. 163: schedules an advisor reopened this term, so the "Many schedules reopened" flag has data. Seeded here,
  // after the advising schedules exist; each reopening is followed by the schedule being processed again.
  for (const r of advisorFeedbackData.reopenedSchedules || []) {
    const student = await findStudentByEmail(r.student);
    const staff = await User.findOne({ email: r.staff.toLowerCase() });
    if (!student || !staff) throw new Error(`Reopened schedule of ${r.student} has no student or staff member`);
    const schedule = await ProcessedSchedule.findOne({ student: student._id }).lean();
    const snapshot = schedule ? { term: schedule.term, studyGroup: schedule.studyGroup, slots: schedule.slots } : { term: r.term };
    const version = (await ActivityLog.countDocuments({ studentId: student._id, action: 'REOPENED' })) + 2;
    await ActivityLog.create({ studentId: student._id, action: 'REOPENED', scheduleVersion: version, userId: staff._id, actionDate: new Date(r.reopenedAt), reopeningReason: r.reason, scheduleSnapshot: snapshot });
    await ActivityLog.create({ studentId: student._id, action: 'PROCESSED', scheduleVersion: version, userId: staff._id, actionDate: new Date(r.processedAt), scheduleSnapshot: snapshot });
  }
  for (const r of advisorFeedbackData.ratings) {
    const student = await findStudentByEmail(r.student);
    const advisor = await aboutAdvisor(r, student);
    if (!student || !advisor) throw new Error(`Advisor rating of ${r.student} has no student or advisor`);
    const [responsiveness, helpfulness, clarity, attitude] = r.scores;
    await AdvisorRating.create({ student: student._id, advisor, term: r.term, responsiveness, helpfulness, clarity, attitude, comment: r.comment });
  }
  const reportByKey = new Map();
  for (const f of advisorFeedbackData.reports) {
    const student = await findStudentByEmail(f.student);
    const advisor = await aboutAdvisor(f, student);
    if (!student || !advisor) throw new Error(`Problem report of ${f.student} has no student or advisor`);
    const doc = await AdvisorFeedback.create({
      student: student._id,
      advisor,
      term: f.term,
      kind: 'PROBLEM',
      category: f.category,
      description: f.description,
      reviewed: Boolean(f.reviewed),
      reviewedAt: f.reviewed ? new Date(f.createdAt) : null,
      createdAt: new Date(f.createdAt),
    });
    reportByKey.set(f.key, doc);
  }
  const timezone = config.UNIVERSITY_TIMEZONE || 'Africa/Cairo';
  const dayFromNow = (days) => {
    const date = new Date(Date.now() + 86400000 * days);
    if (date.getUTCDay() === 5) date.setUTCDate(date.getUTCDate() + (days < 0 ? -1 : 1));
    return date;
  };
  const atTime = (date, time) => {
    const [hours, minutes] = time.split(':').map(Number);
    return localToUtc(timezone, date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hours, minutes);
  };
  for (const [index, m] of advisorFeedbackData.meetings.entries()) {
    const feedback = m.report ? reportByKey.get(m.report) : null;
    const advisor = m.advisor ? await advisorByEmail(m.advisor) : await Advisor.findById(feedback.advisor);
    if (!advisor) throw new Error('Coordinator meeting has no advisor');
    const student = m.participantRole === 'STUDENT' ? await Student.findById(feedback.student) : null;
    const participantUser = student ? student.user : advisor.user;
    const resolvedStart = m.daysFromNow !== undefined && m.start
      ? atTime(dayFromNow(m.daysFromNow), m.start)
      : (m.scheduledAt ? new Date(m.scheduledAt) : null);
    // A previously booked Coordinator meeting that was cancelled in Office Hours: leaves a Cancelled office-hour
    // meeting record while the Coordinator meeting returns to AWAITING_TIME so a new time can be picked.
    if (m.cancelledBooking) {
      const cStart = atTime(dayFromNow(m.cancelledBooking.daysFromNow), m.cancelledBooking.start);
      const cEnd = new Date(cStart.getTime() + 30 * 60000);
      const cancelledAt = new Date(Date.now() - (m.cancelledBooking.cancelledDaysAgo || 1) * 86400000);
      const bookedAt = new Date(cancelledAt.getTime() - 2 * 86400000);
      const cSlot = await OfficeHourSlot.create({
        host: coordinator._id, hostRole: 'COORDINATOR', startsAt: cStart, endsAt: cEnd, modes: ['in_person'],
        location: 'B3.105', status: 'Withdrawn', meeting: null,
      });
      await Meeting.create({
        slot: cSlot._id,
        host: coordinator._id,
        hostRole: 'COORDINATOR',
        guest: participantUser,
        guestRole: m.participantRole,
        student: student?._id || null,
        startsAt: cStart,
        endsAt: cEnd,
        mode: 'in_person',
        location: 'B3.105',
        reason: m.notes,
        status: 'Cancelled',
        cancelledBy: coordinator._id,
        cancelReason: m.cancelledBooking.cancelReason,
        cancelledAt,
        timeSetAt: bookedAt,
        history: [
          { action: 'Booked', by: participantUser, at: bookedAt, detail: 'in person' },
          { action: 'Cancelled', by: coordinator._id, at: cancelledAt, detail: m.cancelledBooking.cancelReason },
        ],
      });
    }
    // Req. 161: a meeting with a time was booked in one of the Coordinator's open office hour times, so it is also an
    // office hour meeting (Booked time + Meeting). AWAITING_TIME has no time yet.
    let officeMeeting = null;
    if (resolvedStart && m.status !== 'AWAITING_TIME') {
      const startsAt = resolvedStart;
      const endsAt = new Date(startsAt.getTime() + 30 * 60000);
      const mode = m.mode === 'ONLINE' ? 'online' : 'in_person';
      officeMeeting = new mongoose.Types.ObjectId();
      const slot = await OfficeHourSlot.create({
        host: coordinator._id, hostRole: 'COORDINATOR', startsAt, endsAt, modes: [mode],
        location: 'B3.105', status: 'Booked', meeting: officeMeeting,
      });
      const bookedAt = new Date(Math.min(Date.now(), startsAt.getTime()) - 3 * 86400000);
      await Meeting.create({
        _id: officeMeeting,
        slot: slot._id,
        host: coordinator._id,
        hostRole: 'COORDINATOR',
        guest: participantUser,
        guestRole: m.participantRole,
        student: student?._id || null,
        startsAt,
        endsAt,
        mode,
        location: mode === 'in_person' ? 'B3.105' : '',
        // The reason the Coordinator wrote when asking for the meeting
        reason: m.notes,
        attendance: m.status === 'COMPLETED' ? 'Attended' : null,
        notes: m.status === 'COMPLETED' ? m.outcome || '' : '',
        // Tasks the Coordinator gave in the meeting (for example: email your students to correct the advice)
        followUps: (m.followUps || []).map((f) => ({
          text: f.text, dueDate: new Date(Date.now() + 86400000 * f.dueInDays).toISOString().slice(0, 10), status: f.status,
          note: f.note || '', submittedAt: f.status === 'Under Review' ? new Date() : null,
          reviewedAt: f.status === 'Completed' ? new Date(Date.now() + 86400000 * f.dueInDays) : null,
        })),
        timeSetAt: bookedAt,
        history: [{ action: 'Booked', by: participantUser, at: bookedAt, detail: mode === 'online' ? 'online' : 'in person' }],
      });
    }
    const created = await CoordinatorMeeting.create({
      participantRole: m.participantRole,
      participantUser,
      advisor: advisor._id,
      student: student?._id || null,
      feedback: feedback?._id || null,
      term: m.term,
      scheduledAt: officeMeeting ? resolvedStart : null,
      mode: officeMeeting ? m.mode : null,
      officeMeeting,
      notes: m.notes || '',
      status: m.status,
      outcome: m.outcome || '',
      completedAt: m.completedAt ? new Date(m.completedAt) : null,
      createdBy: coordinator?._id,
      flagsAtMeeting: m.flagsAtMeeting || [],
    });
    // The request date (shown as "Requested on"): 6 days before a booked meeting, which is before its booking date, or
    // 2 to 6 days ago for a request still waiting for a time. Set directly, since timestamps would make it today.
    const requestedAt = resolvedStart
      ? new Date(resolvedStart.getTime() - 6 * 86400000)
      : new Date(Date.now() - (2 + (index % 5)) * 86400000);
    await CoordinatorMeeting.collection.updateOne({ _id: created._id }, { $set: { createdAt: requestedAt } });
  }
  // Req. 163: the date each Winter 2026 advising schedule was first sent for review, 3 to 9 days after the advisor was assigned.
  // Kirollos Emad's one draft (Layla Fouad) is left unsent so Workload shows 2 dashed rows (Kirollos on Days to send, Filius with 0 students).
  const kirollos = await advisorByEmail('kirollos.emad@guc.edu.eg');
  const drafts = await DraftSchedule.find({ term: 'Winter 2026', sentForReviewAt: null });
  let sent = 0;
  for (const [i, draft] of drafts.entries()) {
    const student = await Student.findById(draft.student).select('advisor currentAdvisorAssignedAt').lean();
    if (!student?.currentAdvisorAssignedAt) continue;
    if (kirollos && String(student.advisor) === String(kirollos._id)) continue;
    const days = 3 + ((i * 5) % 7);
    await DraftSchedule.updateOne({ _id: draft._id }, { $set: { sentForReviewAt: new Date(new Date(student.currentAdvisorAssignedAt).getTime() + days * 86400000) } });
    sent += 1;
  }
  console.log(`Inserted ${advisorFeedbackData.ratings.length} advisor ratings, ${advisorFeedbackData.reports.length} problem reports and ${advisorFeedbackData.meetings.length} Coordinator meetings; ${sent} schedules have a sent-for-review date`);

  // Req. 160: save each finished meeting result now (the server also does this 30 seconds after it starts and every 6 hours),
  // so the Result column on the Meetings page is filled right after seeding.
  const evaluated = await require('../services/advisorFeedbackService').evaluateImprovements();
  console.log(`Saved the result per reason for ${evaluated} completed advisor meetings`);
}

/**
 * 16. Mini Talabat — Campus Food Outlets, Chef Users & Sample Orders (Reqs. F-1 to F-9)
 */
async function seedChefs() {
  const chefMap = {};
  for (const c of chefsData || []) {
    const email = c.email.toLowerCase();
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        fullName: c.fullName || c.name,
        email,
        password: await hashPassword(c.password || 'Password123!'),
        role: 'CHEF',
        status: c.status || 'ACTIVE',
      });
    }
    chefMap[email] = user;
  }
  console.log(`Seeded ${Object.keys(chefMap).length} chef user(s)`);
  return chefMap;
}

async function seedMiniTalabat(chefMap = {}) {
  const outletByName = new Map();

  for (const outletCfg of foodOutletsData || []) {
    const chefEmail = String(outletCfg.chefEmail || outletCfg.chefUser?.email || '').toLowerCase();
    if (!chefEmail) {
      console.warn(`Skipping outlet "${outletCfg.name}" — missing chefEmail`);
      continue;
    }

    // Look up chef from chefMap or DB; if not already there, create from chefs.json or inline fallback
    let chefUser = chefMap[chefEmail] || (await User.findOne({ email: chefEmail }));
    if (!chefUser) {
      const fromChefsJson = (chefsData || []).find((c) => c.email.toLowerCase() === chefEmail);
      chefUser = await User.create({
        fullName: fromChefsJson?.fullName || outletCfg.chefUser?.fullName || `Chef (${outletCfg.name})`,
        email: chefEmail,
        password: await hashPassword(fromChefsJson?.password || outletCfg.chefUser?.password || 'Password123!'),
        role: 'CHEF',
        status: 'ACTIVE',
      });
      chefMap[chefEmail] = chefUser;
    } else if (chefUser.role !== 'CHEF') {
      chefUser.role = 'CHEF';
      await chefUser.save();
    }

    const outletId = new mongoose.Types.ObjectId();
    const menuItemsWithOutlet = (outletCfg.menuItems || []).map((item) => ({
      outletId,
      name: item.name,
      description: item.description || '',
      category: item.category || 'MEALS',
      price: item.price,
      prepTimeMinutes: item.prepTimeMinutes || 10,
      isAvailable: item.isAvailable !== undefined ? Boolean(item.isAvailable) : true,
    }));

    const outletDoc = await FoodOutlet.create({
      _id: outletId,
      name: outletCfg.name,
      location: outletCfg.location,
      operatingHours: outletCfg.operatingHours || '08:00 AM - 06:00 PM',
      isOpen: outletCfg.isOpen !== undefined ? Boolean(outletCfg.isOpen) : true,
      supportsDelivery: outletCfg.supportsDelivery !== undefined ? Boolean(outletCfg.supportsDelivery) : true,
      chefUser: chefUser._id,
      menuItems: menuItemsWithOutlet,
    });

    outletByName.set(outletDoc.name.toLowerCase(), outletDoc);
  }
  console.log(`Inserted ${outletByName.size} campus food outlet(s)`);

  // Sample food orders (foodOrders.json)
  let ordersInserted = 0;
  for (const ordCfg of foodOrdersData || []) {
    const customerUser = await User.findOne({ email: String(ordCfg.customerEmail || '').toLowerCase() });
    const outletDoc = outletByName.get(String(ordCfg.outletName || '').toLowerCase());
    if (!customerUser || !outletDoc) continue;

    let totalAmount = 0;
    const itemSnapshots = [];
    for (const reqItem of ordCfg.items || []) {
      const matchedMenu = outletDoc.menuItems.find(
        (m) => m.name.toLowerCase() === String(reqItem.itemName || '').toLowerCase()
      );
      if (!matchedMenu) continue;
      const qty = Math.max(1, Number(reqItem.quantity) || 1);
      const subtotal = matchedMenu.price * qty;
      totalAmount += subtotal;
      itemSnapshots.push({
        menuItemId: matchedMenu._id,
        name: matchedMenu.name,
        price: matchedMenu.price,
        quantity: qty,
        subtotal,
      });
    }
    if (itemSnapshots.length === 0) continue;

    const createdAt = new Date(Date.now() - (Number(ordCfg.minutesAgo) || 5) * 60 * 1000);
    const estReadyAt = ordCfg.estimatedMinutes
      ? new Date(createdAt.getTime() + Number(ordCfg.estimatedMinutes) * 60 * 1000)
      : null;

    await FoodOrder.create({
      orderNumber: ordCfg.orderNumber,
      customer: customerUser._id,
      outlet: outletDoc._id,
      items: itemSnapshots,
      fulfillmentType: ordCfg.fulfillmentType || 'PICKUP',
      deliveryLocation: (ordCfg.fulfillmentType || 'PICKUP') === 'DELIVERY' ? ordCfg.deliveryLocation : outletDoc.location,
      specialInstructions: ordCfg.specialInstructions || '',
      totalAmount,
      currency: 'EGP',
      paymentMethod: ordCfg.paymentMethod || 'CASH',
      paymentStatus: ordCfg.paymentStatus || 'PENDING',
      cardLast4: ordCfg.cardLast4 || undefined,
      cardBrand: ordCfg.cardBrand || undefined,
      paidAt: ordCfg.paymentStatus === 'PAID' ? createdAt : null,
      status: ordCfg.status || 'PLACED',
      estimatedMinutes: ordCfg.estimatedMinutes ?? null,
      estimatedReadyAt: estReadyAt,
      statusHistory: [{ status: ordCfg.status || 'PLACED', updatedBy: customerUser._id, note: 'Seeded demo order', timestamp: createdAt }],
      createdAt,
      updatedAt: createdAt,
    });
    ordersInserted++;
  }
  console.log(`Inserted ${ordersInserted} sample food order(s)`);
}

async function seed() {
  try {
    console.log('Using:', String(config.MONGO_URI).replace(/\/\/([^:/@]+):[^@]*@/, '//$1:****@'));
    // Home/ISP routes to Atlas can drop individual attempts; retry the connect
    // (nothing has been wiped yet at this point, so retrying is safe).
    const MAX_ATTEMPTS = 6;
    for (let attempt = 1; ; attempt++) {
      try {
        await mongoose.connect(config.MONGO_URI, {
          family: 4,
          serverSelectionTimeoutMS: 20000,
          connectTimeoutMS: 20000,
          socketTimeoutMS: 60000,
          maxPoolSize: 5,
          minPoolSize: 0,
          maxConnecting: 1,
        });
        break;
      } catch (err) {
        if (attempt >= MAX_ATTEMPTS) throw err;
        console.log(`Connect attempt ${attempt}/${MAX_ATTEMPTS} failed (${err.code || err.name}); retrying...`);
        await mongoose.disconnect().catch(() => {});
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    console.log('Connected to MongoDB');

    // 0. Wipe existing data
    await clearDatabase();

    // 1. Staff Registry
    const staffMap = await seedRegisteredStaff();

    // 2. Courses
    await seedCourses();

    // 3. Advisors
    const advisorMap = await seedAdvisors(staffMap);

    // 4. Academic Terms
    const termMap = await seedAcademicTerm();

    // 5. Students
    await seedAdvisingStudents(advisorMap);
    await seedNormalStudents();

    // 6. Transcripts / Academic Records
    await seedTranscripts();

    // 7. Admins & Coordinators
    const adminMap = await seedStaffUsers(staffMap);

    // 8. Offerings & Slots
    const offeringMap = await seedCourseOfferings(termMap, adminMap);
    await seedCourseSlots(termMap, offeringMap);

    // 9. Scheduling Preferences
    for (const pref of schedulingPreferencesData) {
      const u = await User.findOne({ email: pref.studentEmail });
      if (u) {
        const student = await Student.findOne({ user: u._id });
        if (student) {
          const prefDoc = new SchedulingPreference({
            student: student._id,
            term: null,
            status: pref.status || 'SUBMITTED',
            preferredDaysOff: pref.preferredDaysOff || pref.idealDaysOff || [],
            preferredDaysToAttend: pref.preferredDaysToAttend || pref.metadata?.preferredDaysToAttend || [],
            avoidedDays: pref.avoidedDays || pref.metadata?.avoidedDays || [],
            preferredTimeSlots: pref.preferredTimeSlots || [],
            avoidedTimeRanges: pref.avoidedTimeRanges || pref.metadata?.avoidedTimeRanges || [],
            preferredGroups: pref.preferredGroups || [],
            priorityOrder: pref.priorityOrder || pref.metadata?.priorityOrder || [],
            notes: pref.notes || pref.metadata?.notes || '',
            metadata: pref.metadata || {},
          });
          await prefDoc.save();
        }
      }
    }
    console.log('Inserted scheduling preferences');

    // 11. Processed Student Schedules
    // The JSON slots are display copies; link each one to its real CourseSlot (slotId) so seats
    // are counted, and assigning / moving / removing a student frees and takes the right seats.
    const slotIndex = await buildSlotIndex([
      ...new Set(['Winter 2026', ...studentSchedulesData.map((sch) => sch.term).filter(Boolean)]),
    ]);
    const linkedSlots = (sch) => linkSlots(sch?.slots || [], sch?.term || 'Winter 2026', slotIndex).slots;
    const coordinatorUser = await User.findOne({ email: 'minerva.mcgonagall@guc.edu.eg' });
    const activityLogsToInsert = [];

    for (const s of studentSchedulesData) {
      const u = await User.findOne({ email: s.studentEmail.toLowerCase() });
      if (u) {
        const student = await Student.findOne({ user: u._id });
        if (student) {
          await ProcessedSchedule.findOneAndUpdate(
            { student: student._id },
            {
              $set: {
                student: student._id,
                term: s.term || 'Winter 2026',
                studyGroup: student.studyGroup != null ? String(student.studyGroup) : null,
                slots: linkedSlots(s),
                scheduleStatus: s.scheduleStatus || 'Processed',
                status: 'ACTIVE'
              }
            },
            { upsert: true, new: true }
          );
          if (student.studentType === 'NORMAL' && s.scheduleStatus === 'Processed') {
            student.workflowStatus = 'Schedule Assigned';
            student.blockingStep = 'None';
            student.statusUpdatedAt = new Date();
            await student.save();
          }

          // Requirements 123-126: Record schedule processing history (normal students only have PROCESSED)
          if (coordinatorUser && s.scheduleStatus === 'Processed') {
            activityLogsToInsert.push({
              studentId: student._id,
              action: 'PROCESSED',
              scheduleVersion: 1,
              userId: coordinatorUser._id,
              actionDate: new Date('2026-09-01T10:00:00.000Z'),
              scheduleSnapshot: {
                term: s.term || 'Winter 2026',
                studyGroup: student.studyGroup != null ? String(student.studyGroup) : null,
                slots: s.slots || [],
              },
            });
          }
        }
      }
    }
    if (activityLogsToInsert.length > 0) {
      await ActivityLog.insertMany(activityLogsToInsert);
      console.log(`Inserted ${activityLogsToInsert.length} schedule activity logs for processed students (Reqs 123-126)`);
    }
    console.log(`Inserted ${studentSchedulesData.length} processed student schedules`);

    // Later reopenings and processings of schedules that are processed above (Req 82, 123).
    await seedActivityHistory();

    // Seed draft schedule for Sara Hassan (Req 71, 74)
    const saraUser = await User.findOne({ email: 'sara.hassan@student.guc.edu.eg' });
    if (saraUser) {
      const saraStudent = await Student.findOne({ user: saraUser._id });
      if (saraStudent) {
        const edpt201Course = await Course.findOne({ courseCode: 'EDPT 201' });
        const chemt102Course = await Course.findOne({ courseCode: 'CHEMt 102' });
        const math301Course = await Course.findOne({ courseCode: 'MATH 301' });

        const saraDraft = await DraftSchedule.findOneAndUpdate(
          { student: saraStudent._id, term: 'Winter 2026' },
          {
            $set: {
              student: saraStudent._id,
              term: 'Winter 2026',
              courses: [
                { course: edpt201Course._id, courseCode: 'EDPT 201', courseName: edpt201Course.courseName, creditHours: 3, isMandatory: true },
                { course: chemt102Course._id, courseCode: 'CHEMt 102', courseName: chemt102Course.courseName, creditHours: 4, isMandatory: true },
                { course: math301Course._id, courseCode: 'MATH 301', courseName: math301Course.courseName, creditHours: 8, isMandatory: true }
              ],
              // A draft holds its seats: each entry is linked to its CourseSlot (slotId) and courseSlot.json counts it,
              // so removing or changing an entry gives the seat back.
              slots: linkSlots([
                { courseCode: 'CHEMt 102', courseName: 'Chemistry (t)', componentType: 'lecture', groupNumber: '1', day: 'Saturday', startTime: '11:45', endTime: '13:15', room: 'H1', instructor: 'Dr. Maged El-Sisi' },
                { courseCode: 'EDPT 201', courseName: 'Production Technology', componentType: 'lecture', groupNumber: '1', day: 'Sunday', startTime: '10:00', endTime: '11:30', room: 'H13', instructor: 'Dr. Maged El-Sisi' },
                { courseCode: 'CHEMt 102', courseName: 'Chemistry (t)', componentType: 'tutorial', groupNumber: '1', day: 'Sunday', startTime: '15:45', endTime: '17:15', room: 'C4.101', instructor: 'Eng. Mariam Nabil' },
                // MATH 301 needs 2 lectures and 2 tutorials; one tutorial is still missing, so this draft is incomplete.
                { courseCode: 'MATH 301', courseName: 'Mathematics III', componentType: 'lecture', groupNumber: '2', day: 'Sunday', startTime: '13:45', endTime: '15:15', room: 'H14', instructor: 'Dr. Ahmed Hassan' },
                { courseCode: 'MATH 301', courseName: 'Mathematics III', componentType: 'lecture', groupNumber: '2', day: 'Saturday', startTime: '13:45', endTime: '15:15', room: 'H1', instructor: 'Dr. Ahmed Hassan' },
                { courseCode: 'MATH 301', courseName: 'Mathematics III', componentType: 'tutorial', groupNumber: '2', day: 'Tuesday', startTime: '10:00', endTime: '11:30', room: 'C5.202', instructor: 'Eng. Tarek Mansour' },
                { courseCode: 'EDPT 201', courseName: 'Production Technology', componentType: 'tutorial', groupNumber: '3', day: 'Wednesday', startTime: '10:00', endTime: '11:30', room: 'C4.203', instructor: 'Eng. Mariam Nabil' }
              ], 'Winter 2026', slotIndex).slots,
              status: 'Draft',
              version: 1
            }
          },
          { upsert: true, new: true }
        );
        // Her advisor saved this draft on purpose (the builder's Save draft keeps a savedCopy, advisingService.storeSavedCopy).
        // The administrator's read-only view (Req. 31) shows that saved copy, so without it Sara had no schedule there.
        const saraAdvisor = saraStudent.advisor ? await Advisor.findById(saraStudent.advisor).lean() : null;
        const plain = (list) => (list || []).map((item) => (item && item.toObject ? item.toObject() : { ...item }));
        saraDraft.savedCopy = {
          courses: plain(saraDraft.courses),
          slots: plain(saraDraft.slots),
          savedAt: new Date(),
          savedBy: saraAdvisor?.user || null,
        };
        saraDraft.markModified('savedCopy');
        await saraDraft.save();
        console.log('Inserted draft schedule for Sara Hassan');
      }
    }

    // Advising drafts and schedules ready for student review, then their requests.
    await seedAdvisingSchedules(slotIndex);
    await seedSlotChangeRequests();
    await seedRemovalRequests();
    await seedOfficeHours();
    await seedAdvisorFeedback();

    // Seed standard schedule templates for normal students (Req 28, 30, 34, 35)
    const templatesToSeed = [
      {
        major: 'CS',
        semester: 1,
        studyGroup: '1',
        term: 'Winter 2026',
        slots: studentSchedulesData.find((s) => s.studentEmail === 'nadia.hassan@student.guc.edu.eg')?.slots || []
      },
      {
        major: 'CS',
        semester: 1,
        studyGroup: '2',
        term: 'Winter 2026',
        slots: studentSchedulesData.find((s) => s.studentEmail === 'mona.sherif@student.guc.edu.eg')?.slots || []
      },
      {
        major: 'CS',
        semester: 1,
        studyGroup: '3',
        term: 'Winter 2026',
        slots: studentSchedulesData.find((s) => s.studentEmail === 'kareem.hany@student.guc.edu.eg')?.slots || []
      },
      {
        major: 'CS',
        semester: 7,
        studyGroup: '1',
        term: 'Winter 2026',
        slots: studentSchedulesData.find((s) => s.studentEmail === 'rana.abdelrazek@student.guc.edu.eg')?.slots || []
      },
      {
        major: 'CS',
        semester: 7,
        studyGroup: '2',
        term: 'Winter 2026',
        slots: studentSchedulesData.find((s) => s.studentEmail === 'omar.reda@student.guc.edu.eg')?.slots || []
      },
      {
        major: 'DMET',
        semester: 3,
        studyGroup: '1',
        term: 'Winter 2026',
        slots: studentSchedulesData.find((s) => s.studentEmail === 'ali.youssef@student.guc.edu.eg')?.slots || []
      }
    ];

    for (const tpl of templatesToSeed) {
      if (tpl.slots && tpl.slots.length > 0) {
        // Same linking as the schedules above, so each template knows its seats.
        tpl.slots = linkSlots(tpl.slots, tpl.term, slotIndex).slots;
        await ScheduleTemplate.findOneAndUpdate(
          { major: tpl.major, semester: tpl.semester, studyGroup: tpl.studyGroup, term: tpl.term },
          { $set: tpl },
          { upsert: true, new: true }
        );
      }
    }
    console.log('Inserted standard schedule templates');

    // Whole-schedule swap requests of normal students (Req 35-39). The requester's group comes from
    // their student record, and an open request sets the same status as submitting it in the app.
    let swapRequestsCreated = 0;
    for (const item of swapRequestsData) {
      const requesterUser = await User.findOne({ email: item.studentEmail.toLowerCase() });
      const requester = requesterUser ? await Student.findOne({ user: requesterUser._id }) : null;
      if (!requester || requester.studyGroup == null) {
        console.warn(`Skipping swap request for "${item.studentEmail}" (no student or study group)`);
        continue;
      }
      await SwapRequest.create({
        requester: requester._id,
        requesterGroup: String(item.requesterGroup ?? requester.studyGroup),
        desiredGroups: item.desiredGroups,
        term: item.term,
        status: item.status,
        createdAt: item.createdAt ? new Date(item.createdAt) : undefined
      });
      if (item.status === 'Open') {
        requester.workflowStatus = 'Swap Request Open';
        requester.blockingStep = 'Awaiting swap partner or approval';
        await requester.save();
      }
      swapRequestsCreated++;
    }
    console.log(`Inserted ${swapRequestsCreated} swap requests`);

    // 12. Student Wallets & Transactions (Req 89, 91, 94, 102)
    let walletsCreated = 0;
    let walletTxCreated = 0;
    for (const wItem of walletsData) {
      const studentUser = await User.findOne({ email: wItem.studentEmail.toLowerCase() });
      if (studentUser) {
        const wallet = await Wallet.create({
          student: studentUser._id,
          balance: wItem.balance ?? 0,
          status: wItem.status || 'ACTIVE'
        });
        walletsCreated++;

        if (Array.isArray(wItem.transactions) && wItem.transactions.length > 0) {
          // A 24-character hex id links the transaction to its extra-hours request, as a real refund or payment does.
          const txPayloads = wItem.transactions.map((tx) => ({
            wallet: wallet._id,
            amount: tx.amount,
            type: tx.type,
            relatedRequest: mongoose.Types.ObjectId.isValid(tx.relatedRequest) && String(tx.relatedRequest).length === 24
              ? new mongoose.Types.ObjectId(tx.relatedRequest)
              : tx.relatedRequest,
            resultingBalance: tx.resultingBalance,
            createdAt: tx.date ? new Date(tx.date) : daysBefore(tx.daysAgo ?? 1)
          }));
          await WalletTransaction.insertMany(txPayloads);
          walletTxCreated += txPayloads.length;
        }
      }
    }
    console.log(`Inserted ${walletsCreated} student wallets and ${walletTxCreated} wallet transactions`);

    // 12b. Demo notifications for the five main accounts (Reqs 5, 117-121), so the bell has content to show
    const notificationUsers = await User.find({ email: { $in: [...new Set(notificationsData.map((n) => n.userEmail))] } }).select('_id email');
    const notificationUserByEmail = new Map(notificationUsers.map((u) => [u.email, u]));
    const notificationPayloads = notificationsData
      .filter((n) => notificationUserByEmail.has(n.userEmail))
      .map((n) => {
        const createdAt = new Date(Date.now() - n.hoursAgo * 60 * 60 * 1000);
        return {
          userId: notificationUserByEmail.get(n.userEmail)._id,
          type: n.type,
          title: n.title,
          message: n.message,
          isRead: n.isRead,
          readAt: n.isRead ? createdAt : null,
          metadata: { seed: 'profile-notifications' },
          createdAt,
          updatedAt: createdAt,
        };
      });
    await Notification.insertMany(notificationPayloads);
    console.log(`Inserted ${notificationPayloads.length} demo notifications`);

    // 13. Extra Hours Requests (Req 83-95)
    const extraHoursPayloads = [];
    const paymentsToInsert = [];
    const deferredChargesToInsert = [];

    for (const reqItem of extraHoursData) {
      const studentUser = await User.findOne({ email: reqItem.studentEmail.toLowerCase() });
      const advisorUser = await User.findOne({ email: reqItem.advisorEmail.toLowerCase() });
      const termDoc = await AcademicTerm.findOne({ name: reqItem.termName });

      if (studentUser && advisorUser) {
        const studentDoc = await Student.findOne({ user: studentUser._id });
        const advisorDoc = await Advisor.findOne({ user: advisorUser._id });

        if (studentDoc && advisorDoc) {
          const resolvedCourses = [];
          for (const c of reqItem.courses) {
            const courseDoc = await Course.findOne({ courseCode: c.courseCode });
            if (courseDoc) {
              resolvedCourses.push({
                course: courseDoc._id,
                courseCode: courseDoc.courseCode,
                courseName: courseDoc.courseName,
                creditHours: c.creditHours,
                isRepeated: c.isRepeated
              });
            }
          }

          const reqId = reqItem._id ? new mongoose.Types.ObjectId(reqItem._id) : new mongoose.Types.ObjectId();
          const totalCost = reqItem.itemizedCost?.totalCost || 0;
          // An older request carries explicit dates in `timeline`; recent ones are placed a few days back.
          const at = (key, daysAgo) => (reqItem.timeline?.[key]
            ? new Date(reqItem.timeline[key])
            : daysBefore(reqItem.daysAgo?.[key] ?? daysAgo));

          // Build decision history (Req 95)
          const decisionHistory = [
            {
              action: 'SUBMITTED',
              status: 'Submitted',
              actor: {
                user: advisorUser._id,
                role: 'ADVISOR',
                name: advisorUser.fullName || 'Academic Advisor'
              },
              timestamp: at('submittedAt', 7),
              note: `Advisor petitioned for extra credit hours across ${resolvedCourses.length} course(s).`,
              metadata: {
                requestedCreditHours: reqItem.requestedCreditHours,
                totalCost
              }
            }
          ];

          if (reqItem.status === 'APPROVED') {
            decisionHistory.push({
              action: 'COORDINATOR_APPROVED',
              title: 'Coordinator Decision',
              status: 'Approved',
              actor: {
                role: 'COORDINATOR',
                name: 'Minerva McGonagall'
              },
              timestamp: at('approvedAt', 5),
              note: 'Approved overload for winter semester.',
              metadata: { decision: 'APPROVED' }
            });

            if (reqItem.settlementStatus === 'Paid') {
              const pMethod = reqItem.settlementOption === 'GATEWAY' ? 'GATEWAY' : 'WALLET';
              const pRef = `PAY-${pMethod}-${studentDoc.studentId || 'STUD'}-${reqId.toString().slice(-4).toUpperCase()}`;
              decisionHistory.push({
                action: pMethod === 'GATEWAY' ? 'PAID_GATEWAY' : 'PAID_WALLET',
                title: 'Overload Fee Paid & Settled',
                status: 'Paid',
                actor: {
                  user: studentUser._id,
                  role: 'STUDENT',
                  name: studentUser.fullName || 'Student'
                },
                timestamp: at('paidAt', 2),
                note: `Payment completed via ${pMethod === 'GATEWAY' ? 'Payment Gateway (Card)' : 'Student Digital Wallet'}. Reference: ${pRef}.`,
                metadata: {
                  paymentMethod: pMethod,
                  transactionReference: pRef
                }
              });

              decisionHistory.push({
                action: 'HOURS_ACTIVATED',
                title: 'Hours Activated on Schedule',
                status: 'Active',
                actor: {
                  role: 'SYSTEM',
                  name: 'Academic System'
                },
                timestamp: new Date(at('paidAt', 2).getTime() + 1000),
                note: 'The extra credit hours are active on student schedule.',
                metadata: {
                  activatedCreditHours: reqItem.requestedCreditHours
                }
              });

              // Seed Payment document (Req 94)
              paymentsToInsert.push({
                student: studentDoc._id,
                extraHoursRequest: reqId,
                amount: totalCost,
                currency: 'EGP',
                paymentMethod: pMethod,
                transactionReference: pRef,
                status: 'COMPLETED',
                paidAt: at('paidAt', 2),
                gatewayMetadata: pMethod === 'GATEWAY' ? {
                  sandbox: true,
                  cardLast4: '4242',
                  cardBrand: 'Visa Sandbox',
                  authorizedAt: at('paidAt', 2)
                } : undefined
              });
            } else if (reqItem.settlementStatus === 'Deferred to Next Installment') {
              const defRef = `DEF-INST-${studentDoc.studentId || 'STUD'}-${reqId.toString().slice(-5).toUpperCase()}`;
              decisionHistory.push({
                action: 'DEFERRED_TO_INSTALLMENT',
                title: 'Fee Deferred to Next Installment',
                status: 'Deferred to Next Installment',
                actor: {
                  user: studentUser._id,
                  role: 'STUDENT',
                  name: studentUser.fullName || 'Student'
                },
                timestamp: at('deferredAt', 1),
                note: `Settlement deferred to upcoming university installment. Deferral Reference: ${defRef}.`,
                metadata: {
                  installmentReference: defRef
                }
              });

              decisionHistory.push({
                action: 'HOURS_ACTIVATED',
                title: 'Hours Activated on Schedule',
                status: 'Active',
                actor: {
                  role: 'SYSTEM',
                  name: 'Academic System'
                },
                timestamp: new Date(at('deferredAt', 1).getTime() + 1000),
                note: 'The extra credit hours are active on student schedule.',
                metadata: {
                  activatedCreditHours: reqItem.requestedCreditHours
                }
              });

              // Seed DeferredCharge document (Req 94)
              deferredChargesToInsert.push({
                student: studentDoc._id,
                extraHoursRequest: reqId,
                request: reqId,
                term: termDoc ? termDoc._id : (await AcademicTerm.findOne())._id,
                amount: totalCost,
                currency: 'EGP',
                installmentReference: defRef,
                status: 'OUTSTANDING',
                confirmedAt: at('deferredAt', 1)
              });
            } else if (reqItem.settlementStatus === 'Awaiting Payment Choice') {
              decisionHistory.push({
                action: 'AWAITING_PAYMENT_CHOICE',
                title: 'Awaiting Student Payment Choice',
                status: 'Awaiting Payment Choice',
                actor: {
                  user: studentUser._id,
                  role: 'STUDENT',
                  name: studentUser.fullName || 'Student'
                },
                timestamp: at('approvedAt', 4),
                note: 'Student must choose to Pay Now (Wallet/Card) or Defer to Next Installment.',
                metadata: {
                  totalCost,
                  availableOptions: ['WALLET', 'GATEWAY', 'INSTALLMENT']
                }
              });
            } else if (reqItem.settlementStatus === 'Failed') {
              // A declined card payment (Req 93): nothing is charged and the student may retry or defer.
              decisionHistory.push({
                action: 'PAYMENT_FAILED',
                status: 'Failed',
                actor: { user: studentUser._id, role: 'STUDENT', name: studentUser.fullName || 'Student' },
                timestamp: at('failedAt', 1),
                note: 'Your card was declined. Nothing was charged. Try another card or add the fee to your next installment.'
              });
            }
          } else if (reqItem.status === 'REJECTED') {
            decisionHistory.push({
              action: 'COORDINATOR_REJECTED',
              status: 'Rejected',
              actor: {
                role: 'COORDINATOR',
                name: 'Minerva McGonagall'
              },
              timestamp: at('rejectedAt', 5),
              note: reqItem.coordinatorResponse || 'Overload petition rejected by coordinator.',
              metadata: { decision: 'REJECTED' }
            });
          } else if (reqItem.status === 'WITHDRAWN') {
            decisionHistory.push({
              action: 'WITHDRAWN',
              status: 'Withdrawn',
              actor: { user: advisorUser._id, role: 'ADVISOR', name: advisorUser.fullName || 'Academic Advisor' },
              timestamp: at('withdrawnAt', 1),
              note: 'Extra-hours request withdrawn by the advisor before the decision.'
            });
          } else if (reqItem.status === 'CANCELLED' && reqItem.settlementStatus === 'Cancelled') {
            // Approved and deferred, then cancelled: the deferred charge is kept as cancelled (Req. 102).
            const coordinatorUser = await User.findOne({ role: 'COORDINATOR' });
            const coordinator = { user: coordinatorUser?._id, role: 'COORDINATOR', name: coordinatorUser?.fullName };
            const defRef = `DEF-INST-${studentDoc.studentId || 'STUD'}-${reqId.toString().slice(-5).toUpperCase()}`;
            decisionHistory.push(
              { action: 'COORDINATOR_APPROVED', title: 'Coordinator Decision', status: 'Approved', actor: coordinator, timestamp: at('approvedAt', 5), note: reqItem.coordinatorResponse, metadata: { decision: 'APPROVED' } },
              { action: 'DEFERRED_TO_INSTALLMENT', title: 'Fee Deferred to Next Installment', status: 'Deferred to Next Installment', actor: { user: studentUser._id, role: 'STUDENT', name: studentUser.fullName }, timestamp: at('deferredAt', 3), note: `Settlement deferred to upcoming university installment. Deferral Reference: ${defRef}.`, metadata: { installmentReference: defRef } },
              { action: 'CANCELLED', title: 'Request Cancelled', status: 'Cancelled', actor: coordinator, timestamp: at('cancelledAt', 2), note: reqItem.cancellationReason }
            );
            deferredChargesToInsert.push({
              student: studentDoc._id,
              extraHoursRequest: reqId,
              request: reqId,
              term: termDoc._id,
              amount: totalCost,
              currency: 'EGP',
              installmentReference: defRef,
              status: 'CANCELLED',
              confirmedAt: at('deferredAt', 3)
            });
            reqItem.refundHistory = [{ refundedBy: coordinatorUser?._id, refundedAt: at('cancelledAt', 2), type: 'DEFERRED_CANCEL', notes: 'Reversed DEFERRED_CANCEL by COORDINATOR' }];
            reqItem.cancelledBy = coordinatorUser?._id;
          } else if (reqItem.status === 'CANCELLED' && reqItem.settlementStatus === 'Refunded') {
            // Approved, paid, then cancelled and refunded to the wallet by the coordinator (Req. 102).
            const pMethod = reqItem.settlementOption === 'GATEWAY' ? 'GATEWAY' : 'WALLET';
            const pRef = `PAY-${pMethod}-${studentDoc.studentId || 'STUD'}-${reqId.toString().slice(-4).toUpperCase()}`;
            const coordinatorUser = await User.findOne({ role: 'COORDINATOR' });
            const coordinatorName = coordinatorUser?.fullName || 'Minerva McGonagall';

            decisionHistory.push({
              action: 'COORDINATOR_APPROVED',
              title: 'Coordinator Decision',
              status: 'Approved',
              actor: { user: coordinatorUser?._id, role: 'COORDINATOR', name: coordinatorName },
              timestamp: at('approvedAt', 5),
              note: reqItem.coordinatorResponse || 'Approved overload.',
              metadata: { decision: 'APPROVED' }
            });

            decisionHistory.push({
              action: pMethod === 'GATEWAY' ? 'PAID_GATEWAY' : 'PAID_WALLET',
              title: 'Overload Fee Paid & Settled',
              status: 'Paid',
              actor: { user: studentUser._id, role: 'STUDENT', name: studentUser.fullName || 'Student' },
              timestamp: at('paidAt', 3),
              note: `Payment completed via ${pMethod === 'GATEWAY' ? 'Payment Gateway (Card)' : 'Student Digital Wallet'}. Reference: ${pRef}.`,
              metadata: { paymentMethod: pMethod, transactionReference: pRef }
            });

            decisionHistory.push({
              action: 'CANCELLED',
              title: 'Request Cancelled',
              status: 'Cancelled',
              actor: reqItem.cancelledByRole === 'COORDINATOR'
                ? { user: coordinatorUser?._id, role: 'COORDINATOR', name: coordinatorName }
                : { user: advisorUser._id, role: 'ADVISOR', name: advisorUser.fullName || 'Academic Advisor' },
              timestamp: at('cancelledAt', 2),
              note: reqItem.cancellationReason || 'Extra-hours request cancelled.'
            });

            decisionHistory.push({
              action: 'REFUNDED',
              title: 'Refunded to Wallet',
              status: 'Refunded',
              actor: { user: coordinatorUser?._id, role: 'COORDINATOR', name: coordinatorName },
              timestamp: at('refundedAt', 1),
              note: 'Amount refunded to the student wallet and the extra hours reversed.',
              metadata: { refundedAmount: totalCost }
            });

            // The original payment stays on record, marked refunded (Req 94).
            paymentsToInsert.push({
              student: studentDoc._id,
              extraHoursRequest: reqId,
              amount: totalCost,
              currency: 'EGP',
              paymentMethod: pMethod,
              transactionReference: pRef,
              status: 'REFUNDED',
              paidAt: at('paidAt', 3),
              gatewayMetadata: pMethod === 'GATEWAY'
                ? { sandbox: true, cardLast4: '4242', cardBrand: 'Visa Sandbox', authorizedAt: at('paidAt', 3) }
                : undefined
            });

            reqItem.refundHistory = reqItem.refundHistory || [{
              refundedBy: coordinatorUser?._id,
              refundedAt: at('refundedAt', 1),
              type: 'WALLET_REFUND',
              notes: 'Reversed WALLET_REFUND by COORDINATOR'
            }];
            reqItem.cancelledBy = reqItem.cancelledByRole === 'COORDINATOR' ? coordinatorUser?._id : advisorUser._id;
          }

          extraHoursPayloads.push({
            _id: reqId,
            student: studentDoc._id,
            advisor: advisorDoc._id,
            term: termDoc ? termDoc._id : (await AcademicTerm.findOne())._id,
            courses: resolvedCourses,
            requestedCreditHours: reqItem.requestedCreditHours,
            itemizedCost: reqItem.itemizedCost,
            status: reqItem.status || 'PENDING',
            coordinatorResponse: reqItem.coordinatorResponse || '',
            settlementOption: reqItem.settlementOption || 'PENDING',
            settlementStatus: reqItem.settlementStatus || null,
            isApplied: Boolean(reqItem.isApplied),
            appliedAt: reqItem.isApplied ? at(reqItem.settlementStatus === 'Paid' ? 'paidAt' : 'deferredAt', 2) : undefined,
            refundHistory: reqItem.refundHistory || [],
            cancellationReason: reqItem.cancellationReason || undefined,
            cancelledBy: reqItem.cancelledBy || undefined,
            cancelledAt: reqItem.status === 'CANCELLED' ? at('cancelledAt', 2) : undefined,
            createdAt: at('submittedAt', 7),
            updatedAt: decisionHistory[decisionHistory.length - 1].timestamp,
            decisionHistory
          });
        }
      }
    }

    if (extraHoursPayloads.length > 0) {
      await ExtraHoursRequest.insertMany(extraHoursPayloads);
      console.log(`Inserted ${extraHoursPayloads.length} extra-hours requests`);
    } else {
      console.warn('No extra-hours requests inserted (check student/advisor emails and terms)');
    }

    if (paymentsToInsert.length > 0) {
      await Payment.insertMany(paymentsToInsert);
      console.log(`Inserted ${paymentsToInsert.length} official payment receipts (Req 94)`);
    }

    if (deferredChargesToInsert.length > 0) {
      await DeferredCharge.insertMany(deferredChargesToInsert);
      console.log(`Inserted ${deferredChargesToInsert.length} official deferred charges (Req 94)`);
    }

    // Paid and deferred requests have activated their hours; every student's schedule status follows their requests.
    for (const request of extraHoursPayloads) {
      if (request.isApplied) {
        await Student.updateOne({ _id: request.student }, { $inc: { approvedExtraHours: request.requestedCreditHours } });
      }
    }
    for (const studentId of new Set(extraHoursPayloads.map((r) => String(r.student)))) {
      await refreshWorkflowStatus(studentId);
    }

    // 14. Graduation Plans (Req 103-107)
    const graduationPlanPayloads = [];
    for (const planItem of graduationPlansData) {
      const studentUser = await User.findOne({ email: planItem.studentEmail.toLowerCase() });
      const advisorUser = await User.findOne({ email: planItem.advisorEmail.toLowerCase() });

      if (studentUser && advisorUser) {
        const studentDoc = await Student.findOne({ user: studentUser._id });
        const advisorDoc = await Advisor.findOne({ user: advisorUser._id });

        if (studentDoc && advisorDoc) {
          const resolvedTerms = [];
          for (const term of planItem.plannedTerms) {
            const resolvedCourses = [];
            for (const courseItem of term.courses) {
              const courseDoc = await Course.findOne({ courseCode: courseItem.courseCode });
              if (courseDoc) {
                resolvedCourses.push({
                  course: courseDoc._id,
                  courseCode: courseDoc.courseCode,
                  creditHours: courseItem.creditHours,
                  isExitExam: courseItem.isExitExam || false
                });
              }
            }
            resolvedTerms.push({
              termName: term.termName,
              termSeason: term.termSeason,
              academicYear: term.academicYear,
              courses: resolvedCourses,
              totalCredits: term.totalCredits
            });
          }

          graduationPlanPayloads.push({
            student: studentDoc._id,
            advisor: advisorDoc._id,
            status: planItem.status || 'DRAFT',
            totalRemainingCredits: planItem.totalRemainingCredits,
            plannedTerms: resolvedTerms,
            submittedAt: planItem.submittedAt ? new Date(planItem.submittedAt) : undefined,
            coordinatorResponse: planItem.coordinatorResponse || undefined,
            decidedAt: planItem.decidedAt ? new Date(planItem.decidedAt) : undefined,
            decisionHistory: (planItem.decisionHistory || []).map((h) => ({
              decision: h.decision,
              note: h.note,
              decidedAt: new Date(h.decidedAt)
            }))
          });
        }
      }
    }

    if (graduationPlanPayloads.length > 0) {
      await GraduationPlan.insertMany(graduationPlanPayloads);
      console.log(`Inserted ${graduationPlanPayloads.length} graduation plans`);
    }

    // 15. Exit Exam Requests (Req 108-109)
    const exitExamPayloads = [];
    for (const exitItem of exitExamRequestsData) {
      const studentUser = await User.findOne({ email: exitItem.studentEmail.toLowerCase() });
      const advisorUser = await User.findOne({ email: exitItem.advisorEmail.toLowerCase() });

      if (studentUser && advisorUser) {
        const studentDoc = await Student.findOne({ user: studentUser._id });
        const advisorDoc = await Advisor.findOne({ user: advisorUser._id });
        const courseDoc = await Course.findOne({ courseCode: exitItem.courseCode });

        if (studentDoc && advisorDoc && courseDoc) {
          exitExamPayloads.push({
            student: studentDoc._id,
            advisor: advisorDoc._id,
            course: courseDoc._id,
            courseCode: courseDoc.courseCode,
            reason: exitItem.reason,
            status: exitItem.status || 'PENDING',
            coordinatorResponse: exitItem.coordinatorResponse || '',
            ...(exitItem.createdAt ? { createdAt: new Date(exitItem.createdAt) } : {})
          });
        }
      }
    }

    if (exitExamPayloads.length > 0) {
      await ExitExamRequest.insertMany(exitExamPayloads);
      console.log(`Inserted ${exitExamPayloads.length} exit exam requests`);
    }

    const chefMap = await seedChefs();
    await seedMiniTalabat(chefMap);

    console.log('Seeding complete');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

seed();