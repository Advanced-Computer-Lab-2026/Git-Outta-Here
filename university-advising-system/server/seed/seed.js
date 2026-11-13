const dns = require('dns');
const net = require('net');
if (dns.setDefaultResultOrder) dns.setDefaultResultOrder('ipv4first');
if (net.setDefaultAutoSelectFamily) net.setDefaultAutoSelectFamily(false);

const mongoose = require('mongoose');
const config = require('../config/env');
const { hashPassword } = require('../utils/passwordUtils');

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
const ScheduleTemplate = require('../models/ScheduleTemplate');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const SwapRequest = require('../models/SwapRequest');
const SchedulingPreference = require('../models/SchedulingPreference');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const GraduationPlan = require('../models/GraduationPlan');
const ExitExamRequest = require('../models/ExitExamRequest');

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
const extraHoursData2 = require('./data/extraHours2.json');
const swapData = require('./data/swapRequest.json');
const studentSchedulesData = require('./data/studentSchedules.json');
const schedulingPreferencesData = require('./data/schedulingPreferences.json');
const transcriptData = require('./data/transcripts.json');
const graduationPlansData = require('./data/graduationPlans.json');
const exitExamRequestsData = require('./data/exitExamRequests.json');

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
      workflowStatus: s.workflowStatus || 'Not Assigned',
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
 * 6. Transcripts / Academic Records Seeding
 */
async function seedTranscripts() {
  const allStudents = await Student.find({});
  // const allCourses = await Course.find({ status: 'ACTIVE' }).lean();
  const allCourses = await Course.find({}).lean();
  const transcriptStudentEmails = new Set(transcriptData.map((transcript) => transcript.studentEmail));
  const studentsByEmail = new Map(
    (await User.find({ email: { $in: [...transcriptStudentEmails] } }).select('_id email'))
      .map((user) => [user.email, user._id])
  );
  const studentIdsByUserId = new Map(allStudents.map((student) => [student.user.toString(), student]));
  const transcriptUserIds = new Set([...studentsByEmail.values()].map((userId) => userId.toString()));
  const coursesByCode = new Map(allCourses.map((course) => [course.courseCode, course]));

  if (allCourses.length === 0) {
    console.warn('No active courses found. Skipping transcript seeding.');
    return;
  }

  const passingGrades = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D'];
  const recordsToInsert = transcriptData.flatMap(({ studentEmail, records }) => {
    const userId = studentsByEmail.get(studentEmail);
    if (!userId) {
      throw new Error(`Transcript fixture user not found: ${studentEmail}`);
    }
    const student = studentIdsByUserId.get(userId.toString());
    if (!student) {
      throw new Error(`Transcript fixture student not found: ${studentEmail}`);
    }

    return records.map((record) => {
      const course = coursesByCode.get(record.courseCode);
      if (!course) {
        throw new Error(`Transcript fixture course not found or inactive: ${record.courseCode}`);
      }
      if (course.major !== 'BOTH' && course.major !== student.major) {
        throw new Error(`Transcript course ${record.courseCode} is not valid for ${studentEmail}`);
      }

      return {
        student: student._id,
        course: course._id,
        semester: record.semester,
        academicYear: record.academicYear,
        termSeason: record.termSeason,
        status: record.status,
        grade: record.grade,
      };
    });
  });

  for (const student of allStudents) {
    if (transcriptUserIds.has(student.user.toString())) continue;

    const currentSem = student.currentSemester || 1;
    // Map to track unique combinations of (courseId, academicYear, termSeason)
    const registeredKeys = new Set();
    // Track courses the student failed and needs to retake
    const pendingFailedCourses = [];

    const eligibleCourses = allCourses.filter(
      (c) => c.major === 'BOTH' || c.major === student.major
    );

    // Higher fail rate for advising students / probation students
    const isProbationOrAdvising = student.academicStanding === 'PROBATION' || student.gpa < 2.0;

    // 1. Process Past Completed Semesters (sem < currentSem)
    for (let sem = 1; sem < currentSem; sem++) {
      const yearOffset = Math.floor((sem - 1) / 2);
      const startYear = 2023 - (Math.ceil(currentSem / 2) - yearOffset);
      const academicYear = `${startYear}-${startYear + 1}`; // Using hyphens
      const termSeason = sem % 2 === 1 ? 'WINTER' : 'SPRING';

      // Pick regular new courses for this semester
      const semCourses = eligibleCourses.filter((c) => {
        const recSems = Array.isArray(c.recommendedSemester)
          ? c.recommendedSemester
          : c.recommendedSemesters || [];
        return recSems.includes(sem);
      }).slice(0, 4);

      // Mix in any pending failed course retakes from earlier semesters
      const retakeCourse = pendingFailedCourses.shift();
      const coursesToAssign = retakeCourse ? [retakeCourse, ...semCourses] : semCourses;

      for (const course of coursesToAssign) {
        const courseId = course._id.toString();
        const recordKey = `${courseId}_${academicYear}_${termSeason}`;

        if (registeredKeys.has(recordKey)) continue;

        // Decide whether this attempt is a Fail ('F') or Pass
        // ~35% failure chance for probation/advising students, ~5% for normal students
        const shouldFail = isProbationOrAdvising ? Math.random() < 0.35 : Math.random() < 0.05;

        if (shouldFail) {
          recordsToInsert.push({
            student: student._id,
            course: course._id,
            semester: sem,
            academicYear: academicYear,
            termSeason: termSeason,
            status: 'COMPLETED',
            grade: 'F',
          });
          // Queue this course to be retaken in a later term
          pendingFailedCourses.push(course);
        } else {
          recordsToInsert.push({
            student: student._id,
            course: course._id,
            semester: sem,
            academicYear: academicYear,
            termSeason: termSeason,
            status: 'COMPLETED',
            grade: passingGrades[Math.floor(Math.random() * passingGrades.length)],
          });
        }

        registeredKeys.add(recordKey);
      }
    }

    // 2. Process Current Semester (In-Progress / Retakes)
    const currentYearOffset = Math.floor((currentSem - 1) / 2);
    const currentStartYear = 2023 - (Math.ceil(currentSem / 2) - currentYearOffset);
    const currentAcademicYear = `${currentStartYear}-${currentStartYear + 1}`;
    const currentTermSeason = currentSem % 2 === 1 ? 'WINTER' : 'SPRING';

    // Current fresh courses
    const currentSemCourses = eligibleCourses.filter((c) => {
      const recSems = Array.isArray(c.recommendedSemester)
        ? c.recommendedSemester
        : c.recommendedSemesters || [];
      return recSems.includes(currentSem);
    }).slice(0, 4);

    // Combine remaining retakes with new courses
    const currentCoursesToAssign = [...pendingFailedCourses, ...currentSemCourses];

    for (const course of currentCoursesToAssign) {
      const courseId = course._id.toString();
      const recordKey = `${courseId}_${currentAcademicYear}_${currentTermSeason}`;

      if (registeredKeys.has(recordKey)) continue;

      recordsToInsert.push({
        student: student._id,
        course: course._id,
        semester: currentSem,
        academicYear: currentAcademicYear,
        termSeason: currentTermSeason,
        status: 'CURRENT',
      });

      registeredKeys.add(recordKey);
    }
  }

  if (recordsToInsert.length > 0) {
    await AcademicRecord.insertMany(recordsToInsert);
    console.log(`Inserted ${recordsToInsert.length} academic records across ${allStudents.length} students (including failed course records)`);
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
  const allCourses = await Course.find({ status: 'ACTIVE' }, 'courseCode _id').lean();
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
  const slotPayloads = courseSlotData
    .map((s) => {
      const offeringId = offeringMap[new mongoose.Types.ObjectId(s.offeringId).toString()];
      if (!offeringId) {
        console.warn(`No offering found for offeringId "${s.offeringId}" – skipping slot`);
        return null;
      }
      return {
        offering: offeringId,
        term: termMap[s.termId] || new mongoose.Types.ObjectId(s.termId),
        type: s.type,
        groupNumber: s.groupNumber,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        maxCapacity: s.maxCapacity,
        assignedCount: s.assignedCount || 0,
      };
    })
    .filter(Boolean);

  const slots = await CourseSlot.insertMany(slotPayloads);
  console.log(`Inserted ${slots.length} course slots`);

  // Ensure every published course offering has all required component slots seeded
  const publishedOfferings = await CourseOffering.find({ publicationStatus: 'published' })
    .populate('course')
    .lean();
  const autoSlots = [];
  const stdTimes = [
    { startTime: '08:15', endTime: '09:45' },
    { startTime: '10:00', endTime: '11:30' },
    { startTime: '11:45', endTime: '13:15' },
    { startTime: '13:45', endTime: '15:15' },
    { startTime: '15:45', endTime: '17:15' },
  ];

  for (let i = 0; i < publishedOfferings.length; i++) {
    const off = publishedOfferings[i];
    const course = off.course;
    if (!course) continue;
    const existing = await CourseSlot.find({ offering: off._id }).lean();
    const hasLec = existing.some((s) => s.type === 'lecture');
    const hasTut = existing.some((s) => s.type === 'tutorial');
    const hasLab = existing.some((s) => s.type === 'lab');

    const needLec = (course.lectureHours || 0) > 0 || (!course.lectureHours && !course.tutorialHours && !course.labHours);
    const needTut = (course.tutorialHours || 0) > 0;
    const needLab = (course.labHours || 0) > 0;

    const tSlot = stdTimes[i % stdTimes.length];
    const tutSlot = stdTimes[(i + 1) % stdTimes.length];
    const labSlot = stdTimes[(i + 2) % stdTimes.length];

    if (needLec && !hasLec) {
      autoSlots.push(
        {
          offering: off._id,
          term: off.term,
          type: 'lecture',
          groupNumber: 1,
          day: 'Saturday',
          startTime: tSlot.startTime,
          endTime: tSlot.endTime,
          room: `H${11 + (i % 6)}`,
          maxCapacity: 250,
          assignedCount: 0,
        },
        {
          offering: off._id,
          term: off.term,
          type: 'lecture',
          groupNumber: 2,
          day: 'Monday',
          startTime: tSlot.startTime,
          endTime: tSlot.endTime,
          room: `H${11 + (i % 6)}`,
          maxCapacity: 250,
          assignedCount: 0,
        }
      );
    }
    if (needTut && !hasTut) {
      ['Sunday', 'Tuesday', 'Wednesday'].forEach((day, gIdx) => {
        autoSlots.push({
          offering: off._id,
          term: off.term,
          type: 'tutorial',
          groupNumber: gIdx + 1,
          day,
          startTime: tutSlot.startTime,
          endTime: tutSlot.endTime,
          room: `C5.${201 + ((i + gIdx) % 15)}`,
          maxCapacity: 30,
          assignedCount: 0,
        });
      });
    }
    if (needLab && !hasLab) {
      ['Sunday', 'Tuesday', 'Thursday'].forEach((day, gIdx) => {
        autoSlots.push({
          offering: off._id,
          term: off.term,
          type: 'lab',
          groupNumber: gIdx + 1,
          day,
          startTime: labSlot.startTime,
          endTime: labSlot.endTime,
          room: `C7.${101 + ((i + gIdx) % 10)} LAB`,
          maxCapacity: 25,
          assignedCount: 0,
        });
      });
    }
  }

  if (autoSlots.length > 0) {
    await CourseSlot.insertMany(autoSlots);
    console.log(`Auto-seeded ${autoSlots.length} missing course slots for published offerings`);
  }
}

async function seed() {
  try {
    console.log('MONGO_URI =', JSON.stringify(config.MONGO_URI));
    console.log('Using:', config.MONGO_URI);
    await mongoose.connect(config.MONGO_URI, {
      family: 4,
      serverSelectionTimeoutMS: 45000,
      connectTimeoutMS: 45000,
      maxPoolSize: 5,
      minPoolSize: 0,
      maxConnecting: 1,
    });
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

    // await ExtraHoursRequest.insertMany(extraHoursData);
    // for (const swap of swapData) {
    //   const email = (swap.requesterEmail || swap.requesterStudentEmail || '').toLowerCase();
    //   const u = await User.findOne({ email });
    //   if (u) {
    //     const student = await Student.findOne({ user: u._id });
    //     if (student) {
    //       await SwapRequest.create({
    //         requester: student._id,
    //         requesterGroup: swap.requesterGroup || String(student.studyGroup || '1'),
    //         desiredGroups: swap.desiredGroups && swap.desiredGroups.length ? swap.desiredGroups : ['1'],
    //         term: swap.term || 'Winter 2027',
    //         status: ['Open', 'Completed', 'Withdrawn', 'Expired'].includes(swap.status) ? swap.status : 'Open',
    //         createdAt: swap.createdAt || new Date()
    //       });
    //     }
    //   }
    // }
    // console.log('Inserted swap requests');

    // 9. Extra CSV Courses
    const csvCourses = [
    //   { courseCode: 'CSEN 102', courseName: 'Introduction to Computer Science', creditHours: 4, courseType: 'core', recommendedSemester: [1, 2], offeringSeason: ['Winter', 'Spring'], faculty: 'MET', major: 'CS', prerequisites: [] },
    //   { courseCode: 'CSEN 103', courseName: 'Maths', creditHours: 4, courseType: 'core', recommendedSemester: [1], offeringSeason: ['Winter'], faculty: 'MET', major: 'CS', prerequisites: ['CSEN 102'] },
    //   { courseCode: 'CHEMP', courseName: 'Chemistry', creditHours: 4, courseType: 'core', recommendedSemester: [1], offeringSeason: ['Spring'], faculty: 'MET', major: 'CS', prerequisites: [] },
    //   { courseCode: 'PHY 101', courseName: 'Physics', creditHours: 4, courseType: 'core', recommendedSemester: [1], offeringSeason: ['Winter'], faculty: 'MET', major: 'CS', prerequisites: [] },
    //   { courseCode: 'PT 101', courseName: 'Production Technology', creditHours: 2, courseType: 'elective', recommendedSemester: [2], offeringSeason: ['Spring'], faculty: 'MET', major: 'CS', prerequisites: [] }
    ];

    for (const c of csvCourses) {
      await Course.findOneAndUpdate({ courseCode: c.courseCode }, c, { upsert: true });
    }
    console.log('Inserted extra CSV test courses');

    // 10. Scheduling Preferences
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

    // 11. Fake Student Schedules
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
                term: s.term || 'Winter 2027',
                studyGroup: String(student.studyGroup || '1'),
                slots: s.slots,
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
        }
      }
    }
    console.log('Inserted fake student schedules');

    // 12. Wallet for Ahmed Ali
    const ahmedUser = await User.findOne({ email: 'ahmed.ali@student.guc.edu.eg' });
    if (ahmedUser) {
      const ahmedStudent = await Student.findOne({ user: ahmedUser._id });
      if (ahmedStudent) {
        const wallet = await Wallet.create({ student: ahmedUser._id, balance: 2500 });
       await WalletTransaction.insertMany([
  { 
    wallet: wallet._id, 
    amount: 3000, 
    type: 'payment', 
    relatedRequest: 'Initial Tuition Payment', 
    resultingBalance: 3000 
  },
  { 
    wallet: wallet._id, 
    amount: -500, 
    type: 'debit', 
    relatedRequest: 'Course Registration Fee - CSEN 102', 
    resultingBalance: 2500 
  },
]);
      }
    }
    console.log('Inserted test wallet for Ahmed Ali');

    // 13. Extra Hours Requests
    const extraHoursPayloads = [];
    for (const reqItem of extraHoursData2) {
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

          extraHoursPayloads.push({
            _id: reqItem._id ? new mongoose.Types.ObjectId(reqItem._id) : undefined,
            student: studentDoc._id,
            advisor: advisorDoc._id,
            term: termDoc ? termDoc._id : (await AcademicTerm.findOne())._id,
            courses: resolvedCourses,
            requestedCreditHours: reqItem.requestedCreditHours,
            itemizedCost: reqItem.itemizedCost,
            status: reqItem.status || 'PENDING',
            coordinatorResponse: reqItem.coordinatorResponse || '',
            settlementOption: reqItem.settlementOption || 'PENDING',
            settlementStatus: reqItem.settlementStatus || 'UNSETTLED'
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
            submittedAt: planItem.submittedAt ? new Date(planItem.submittedAt) : undefined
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
            coordinatorResponse: exitItem.coordinatorResponse || ''
          });
        }
      }
    }

    if (exitExamPayloads.length > 0) {
      await ExitExamRequest.insertMany(exitExamPayloads);
      console.log(`Inserted ${exitExamPayloads.length} exit exam requests`);
    }

    console.log('Seeding complete');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

seed();