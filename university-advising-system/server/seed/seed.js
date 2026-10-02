const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { hashPassword } = require('../utils/passwordUtils');

const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const Course = require('../models/Course');

const courses = require('./data/course.json');
const advisors = require('./data/advisors.json');
const advisingStudents = require('./data/advisingStudents.json');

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

async function seed() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    await seedCourses();
    const advisorMap = await seedAdvisors();
    await seedAdvisingStudents(advisorMap);

    console.log('Seeding complete');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

seed();