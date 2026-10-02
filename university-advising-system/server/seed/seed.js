const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { hashPassword } = require('../utils/passwordUtils');

const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');

const courses = require('./data/course.json');
const advisors = require('./data/advisors.json');
const advisingStudents = require('./data/advisingStudents.json');
const administratorData = require('./data/administrator.json');
const academicTermData = require('./data/academicTerm.json');
const courseOfferingData = require('./data/courseOffering.json');
const courseSlotData = require('./data/courseSlot.json');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/guc_advising';

/**
 * 1. Courses
 *    Strips any hard-coded _id values so Mongo generates fresh ones.
 */
async function seedCourses() {
  const cleaned = courses.map(({ _id, ...rest }) => rest);
  const inserted = await Course.insertMany(cleaned);
  console.log(`Inserted ${inserted.length} courses`);
}

/**
 * 2. Advisors
 *    - Inserts a User per advisor (hashed password, role ADVISOR).
 *    - Inserts an Advisor doc referencing that User.
 *    - Returns a map { advisorEmail -> Advisor._id } for later use.
 */
async function seedAdvisors() {
  // advisors.json uses `name`; User model uses `fullName`
  const userPayloads = await Promise.all(
    advisors.map(async (a) => ({
      fullName: a.name,
      email: a.email.toLowerCase(),
      password: await hashPassword(a.password),
      role: a.role,
      status: a.status,
    }))
  );

  const users = await User.insertMany(userPayloads);
  console.log(`Inserted ${users.length} advisor users`);

  const advisorDocs = await Advisor.insertMany(
    users.map((u) => ({ user: u._id, status: 'ACTIVE' }))
  );
  console.log(`Inserted ${advisorDocs.length} advisors`);

  // Map advisor email -> Advisor._id
  const advisorMap = {};
  users.forEach((u, i) => {
    advisorMap[u.email] = advisorDocs[i]._id;
  });
  return advisorMap;
}

/**
 * 3. Advising Students
 *    - Inserts a User per student (hashed password, role STUDENT).
 *    - Inserts a Student doc referencing that User and the resolved Advisor.
 *    - `advisorEmail` in the JSON is resolved to an Advisor._id via advisorMap.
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
    if (!advisorId) {
      console.warn(`No Advisor found for ${s.advisorEmail}, setting advisor=null`);
    }
    return {
      user: u._id,
      studentId: s.studentId,
      studentType: s.studentType,
      faculty: s.faculty,
      major: s.major,
      studyGroup: s.studyGroup,
      currentSemester: s.currentSemester,
      gpa: s.gpa,
      academicStanding: s.academicStanding,
      enrollmentStatus: s.enrollmentStatus,
      advisor: advisorId || null,
    };
  });

  const inserted = await Student.insertMany(studentDocs);
  console.log(`Inserted ${inserted.length} advising students`);
}

/**
 * 4. Administrator  (needed as createdBy for CourseOffering)
 *    Inserts the system Administrator user with a stable _id so that
 *    courseOffering.json can reference it by string.
 *    Returns a map { jsonId -> User._id }.
 */
async function seedAdministrator() {
  const userPayloads = await Promise.all(
    administratorData.map(async (a) => ({
      _id: new mongoose.Types.ObjectId(a._id),
      fullName: a.fullName,
      email: a.email.toLowerCase(),
      password: await hashPassword(a.password),
      role: a.role,
      status: a.status,
    }))
  );

  const users = await User.insertMany(userPayloads);
  console.log(`Inserted ${users.length} administrator user(s)`);

  const adminMap = {};
  administratorData.forEach((a, i) => {
    adminMap[a._id] = users[i]._id;
  });
  return adminMap;
}

/**
 * 5. Academic Term  (Req 22 / 23)
 *    Inserts the Winter 2026 academic term with a stable _id so that
 *    courseOffering.json and courseSlot.json can reference it by string.
 *    Returns a map { jsonId -> AcademicTerm._id }.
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
 * 6. Course Offerings  (Req 22 / 23)
 *    - Resolves courseCode -> Course._id (looked up from DB after seedCourses).
 *    - Resolves termId string -> AcademicTerm._id via termMap.
 *    - Resolves createdBy string -> User._id via adminMap.
 *    - Keeps the stable _id from courseOffering.json so slots can reference it.
 *    Returns a map { jsonOfferingId -> mongoose.Types.ObjectId }.
 */
async function seedCourseOfferings(termMap, adminMap) {
  // Build courseCode -> Course._id lookup from the DB
  const allCourses = await Course.find({}, 'courseCode _id').lean();
  const courseCodeMap = {};
  allCourses.forEach((c) => {
    courseCodeMap[c.courseCode] = c._id;
  });

  const offeringPayloads = courseOfferingData.map((o) => {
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

  // Build a map keyed by the json _id string
  const offeringMap = {};
  offeringPayloads.forEach((p) => {
    offeringMap[p._id.toString()] = p._id;
  });
  return offeringMap;
}

/**
 * 7. Course Slots  (Req 22 / 23)
 *    - Resolves offeringId string -> CourseOffering._id via offeringMap.
 *    - Resolves termId string -> AcademicTerm._id via termMap.
 */
async function seedCourseSlots(termMap, offeringMap) {
  const slotPayloads = courseSlotData.map((s) => {
    // offeringMap keys are stored as the _id.toString() (24-char hex)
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
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    await seedCourses();
    const advisorMap = await seedAdvisors();
    await seedAdvisingStudents(advisorMap);
    const adminMap = await seedAdministrator();
    const termMap = await seedAcademicTerm();
    const offeringMap = await seedCourseOfferings(termMap, adminMap);
    await seedCourseSlots(termMap, offeringMap);

    console.log('Seeding complete');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

seed();