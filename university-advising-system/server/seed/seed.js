const mongoose = require('mongoose');
const config = require('../config/env');

const { hashPassword } = require('../utils/passwordUtils');

const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const Course = require('../models/Course');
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
const swapData = require('./data/swapRequest.json');
// const preferenceData = require('./data/schedulingPreferences.json');
// const templateData = require('./data/scheduleTemplate.json');
const studentSchedulesData = require('./data/studentSchedules.json');
const schedulingPreferencesData = require('./data/schedulingPreferences.json');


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
 *    Inserts all registered staff members first to act as the whitelist.
 *    Returns a map { email -> RegisteredStaff._id }.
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
 *    - Now uses staffMap to link to RegisteredStaff.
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
 * 3. Advising Students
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
      enrollmentStatus: s.enrollmentStatus,
      advisor: advisorId || null,
      currentAdvisorAssignedAt: assignedAt,
      workflowStatus: s.workflowStatus,
      blockingStep: s.blockingStep,
      advisingReason: s.advisingReason,
      updatedAt: assignedAt || new Date(),
    };
  });

  const inserted = await Student.insertMany(studentDocs);
  console.log(`Inserted ${inserted.length} advising students`);
}

/**
 * 4. Normal Students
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
      updatedAt: new Date(),
    };
  });

  const insertedStudents = await Student.insertMany(studentDocs);
  console.log(`Inserted ${insertedStudents.length} normal students`);

  // Now, for students who have a studyGroup, we create a ProcessedSchedule
  // so their computed status becomes 'Processed' (Schedule Assigned)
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
 * 5. Administrator & Coordinator
 */
async function seedStaffUsers(staffMap) {
  // Combine admin and coordinator data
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
  administratorData.forEach((a, i) => {
    // Find the user created for this admin email
    const user = users.find(u => u.email === a.email.toLowerCase());
    if (user) adminMap[a._id] = user._id;
  });
  return adminMap;
}

/**
 * 5. Academic Term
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
 * 6. Course Offerings
 */
async function seedCourseOfferings(termMap, adminMap) {
  const allCourses = await Course.find({ status: 'ACTIVE' }, 'courseCode _id').lean();
  const courseCodeMap = {};
  allCourses.forEach((c) => {
    courseCodeMap[c.courseCode] = c._id;
  });

  const offeringPayloads = courseOfferingData.map((o) => {
  // Skip ELCT301 offerings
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
}).filter(Boolean);

  const offerings = await CourseOffering.insertMany(offeringPayloads);
  console.log(`Inserted ${offerings.length} course offerings`);

  const offeringMap = {};
  offeringPayloads.forEach((p) => {
    offeringMap[p._id.toString()] = p._id;
  });
  return offeringMap;
}

/**
 * 7. Course Slots
 */
async function seedCourseSlots(termMap, offeringMap) {
  const slotPayloads = courseSlotData.map((s) => {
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
  }).filter(Boolean);

  const slots = await CourseSlot.insertMany(slotPayloads);
  console.log(`Inserted ${slots.length} course slots`);
}

async function seed() {
  try {
    console.log('MONGO_URI =', JSON.stringify(config.MONGO_URI));
console.log('Using:', config.MONGO_URI);
    await mongoose.connect(config.MONGO_URI);
    console.log('Connected to MongoDB');

    // 0. Wipe existing data
    await clearDatabase();

    // 0. Staff Registry First
    const staffMap = await seedRegisteredStaff();

    // 1. Courses
    await seedCourses();

    // 2. Advisors (linked to staff)
    const advisorMap = await seedAdvisors(staffMap);

    // 3. Advising Students
    await seedAdvisingStudents(advisorMap);

    // 4. Normal Students
    await seedNormalStudents();

    // 5. Admins & Coordinators (linked to staff)
    const adminMap = await seedStaffUsers(staffMap);

    // 6. Terms
    const termMap = await seedAcademicTerm();

    // 7. Offerings
    const offeringMap = await seedCourseOfferings(termMap, adminMap);

    // 8. Slots
    await seedCourseSlots(termMap, offeringMap);
    await ExtraHoursRequest.insertMany(extraHoursData);
    await SwapRequest.insertMany(swapData);
    // await StudentPreference.insertMany(preferenceData);
    // await SchedulingPreference.insertMany(preferenceData);

    
    // 9. Extra CSV Courses (Req 128)
    const csvCourses = [
      { courseCode: 'CSEN 102', courseName: 'Introduction to Computer Science', creditHours: 4, courseType: 'core', recommendedSemesters: [1,2], offeringSeason: ['Winter', 'Spring'], faculty: 'MET', major: 'CS', prerequisites: [] },
      { courseCode: 'CSEN 103', courseName: 'Maths', creditHours: 4, courseType: 'core', recommendedSemesters: [1], offeringSeason: ['Winter'], faculty: 'MET', major: 'CS', prerequisites: ['CSEN 102'] },
      { courseCode: 'CHEMP', courseName: 'Chemistry', creditHours: 4, courseType: 'core', recommendedSemesters: [1], offeringSeason: ['Spring'], faculty: 'MET', major: 'CS', prerequisites: [] },
      { courseCode: 'PHY 101', courseName: 'Physics', creditHours: 4, courseType: 'core', recommendedSemesters: [1], offeringSeason: ['Winter'], faculty: 'MET', major: 'CS', prerequisites: [] },
      { courseCode: 'PT 101', courseName: 'Production Technology', creditHours: 2, courseType: 'elective', recommendedSemesters: [2], offeringSeason: ['Spring'], faculty: 'MET', major: 'CS', prerequisites: [] }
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
             idealDaysOff: pref.idealDaysOff || [],
             preferredDaysToAttend: pref.preferredDaysToAttend || [],
             preferredTimeSlots: pref.preferredTimeSlots || [],
             preferredGroups: pref.preferredGroups || [],
             priorityOrder: pref.priorityOrder || [],
             notes: pref.notes || ''
          });
          await prefDoc.save();
        }
      }
    }
    console.log('Inserted scheduling preferences');

    // 11. Fake Student Schedules
    for (const s of studentSchedulesData) {
      const u = await User.findOne({ email: s.studentEmail });
      if (u) {
        const student = await Student.findOne({ user: u._id });
        if (student) {
          await ProcessedSchedule.findOneAndUpdate(
            { student: student._id },
            { student: student._id, term: 'Winter 2027', slots: s.slots, scheduleStatus: s.scheduleStatus },
            { upsert: true }
          );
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
          { wallet: wallet._id, amount: 3000, type: 'payment', resultingBalance: 3000, metadata: { notes: 'Initial Tuition Payment' } },
          { wallet: wallet._id, amount: -500, type: 'debit', resultingBalance: 2500, metadata: { notes: 'Course Registration Fee - CSEN 102' } }
        ]);
      }
    }
    console.log('Inserted test wallet for Ahmed Ali');
    console.log('Seeding complete');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

seed();
