// // const mongoose = require('mongoose');
// // const path = require('path');
// // require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// // const { hashPassword } = require('../utils/passwordUtils');

// // const User = require('../models/User');
// // const Advisor = require('../models/Advisor');
// // const Student = require('../models/Student');
// // const Course = require('../models/Course');
// // const AcademicTerm = require('../models/AcademicTerm');
// // const CourseOffering = require('../models/CourseOffering');
// // const CourseSlot = require('../models/CourseSlot');
// // const RegisteredStaff = require('../models/RegisteredStaff');

// // const courses = require('./data/course.json');
// // const advisors = require('./data/advisors.json');
// // const advisingStudents = require('./data/advisingStudents.json');
// // const administratorData = require('./data/administrator.json');
// // const coordinatorData = require('./data/coordinator.json');
// // const registeredStaffData = require('./data/registeredStaff.json');
// // const academicTermData = require('./data/academicTerm.json');
// // const courseOfferingData = require('./data/courseOffering.json');
// // const courseSlotData = require('./data/courseSlot.json');

// // const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/guc_advising';

// // /**
// //  * 0. Registered Staff
// //  *    Inserts all registered staff members first to act as the whitelist.
// //  *    Returns a map { email -> RegisteredStaff._id }.
// //  */
// // async function seedRegisteredStaff() {
// //   const cleaned = registeredStaffData.map(({ _id, ...rest }) => rest);
// //   const inserted = await RegisteredStaff.insertMany(cleaned);
// //   console.log(`Inserted ${inserted.length} registered staff`);

// //   const staffMap = {};
// //   inserted.forEach((s) => {
// //     staffMap[s.email.toLowerCase()] = s._id;
// //   });
// //   return staffMap;
// // }

// // /**
// //  * 1. Courses
// //  */
// // async function seedCourses() {
// //   const cleaned = courses.map(({ _id, ...rest }) => rest);
// //   const inserted = await Course.insertMany(cleaned);
// //   console.log(`Inserted ${inserted.length} courses`);
// // }

// // /**
// //  * 2. Advisors
// //  *    - Now uses staffMap to link to RegisteredStaff.
// //  */
// // async function seedAdvisors(staffMap) {
// //   const userPayloads = await Promise.all(
// //     advisors.map(async (a) => ({
// //       fullName: a.name,
// //       email: a.email.toLowerCase(),
// //       password: await hashPassword(a.password),
// //       role: a.role,
// //       status: a.status,
// //       registeredStaff: staffMap[a.email.toLowerCase()] || null,
// //     }))
// //   );

// //   const users = await User.insertMany(userPayloads);
// //   console.log(`Inserted ${users.length} advisor users`);

// //   const advisorDocs = await Advisor.insertMany(
// //     users.map((u) => ({ user: u._id, status: 'ACTIVE' }))
// //   );
// //   console.log(`Inserted ${advisorDocs.length} advisors`);

// //   const advisorMap = {};
// //   users.forEach((u, i) => {
// //     advisorMap[u.email] = advisorDocs[i]._id;
// //   });
// //   return advisorMap;
// // }

// // /**
// //  * 3. Advising Students
// //  */
// // async function seedAdvisingStudents(advisorMap) {
// //   const userPayloads = await Promise.all(
// //     advisingStudents.map(async (s) => ({
// //       fullName: s.fullName,
// //       email: s.email.toLowerCase(),
// //       password: await hashPassword(s.password),
// //       role: s.role,
// //       status: s.status,
// //     }))
// //   );

// //   const users = await User.insertMany(userPayloads);
// //   console.log(`Inserted ${users.length} advising-student users`);

// //   const studentDocs = users.map((u, i) => {
// //     const s = advisingStudents[i];
// //     const advisorId = advisorMap[s.advisorEmail.toLowerCase()];
// //     if (!advisorId) {
// //       console.warn(`No Advisor found for ${s.advisorEmail}, setting advisor=null`);
// //     }
// //     return {
// //       user: u._id,
// //       studentId: s.studentId,
// //       studentType: s.studentType,
// //       faculty: s.faculty,
// //       major: s.major,
// //       studyGroup: s.studyGroup,
// //       currentSemester: s.currentSemester,
// //       gpa: s.gpa,
// //       academicStanding: s.academicStanding,
// //       enrollmentStatus: s.enrollmentStatus,
// //       advisor: advisorId || null,
// //     };
// //   });

// //   const inserted = await Student.insertMany(studentDocs);
// //   console.log(`Inserted ${inserted.length} advising students`);
// // }

// // /**
// //  * 4. Administrator & Coordinator
// //  */
// // async function seedStaffUsers(staffMap) {
// //   // Combine admin and coordinator data
// //   const allStaff = [...administratorData, ...coordinatorData];

// //   const userPayloads = await Promise.all(
// //     allStaff.map(async (s) => ({
// //       _id: s._id ? new mongoose.Types.ObjectId(s._id) : undefined,
// //       fullName: s.fullName,
// //       email: s.email.toLowerCase(),
// //       password: await hashPassword(s.password),
// //       role: s.role,
// //       status: s.status,
// //       registeredStaff: staffMap[s.email.toLowerCase()] || null,
// //     }))
// //   );

// //   const users = await User.insertMany(userPayloads);
// //   console.log(`Inserted ${users.length} admin/coordinator user(s)`);

// //   const adminMap = {};
// //   administratorData.forEach((a, i) => {
// //     // Find the user created for this admin email
// //     const user = users.find(u => u.email === a.email.toLowerCase());
// //     if (user) adminMap[a._id] = user._id;
// //   });
// //   return adminMap;
// // }

// // /**
// //  * 5. Academic Term
// //  */
// // async function seedAcademicTerm() {
// //   const termPayloads = academicTermData.map((t) => ({
// //     _id: new mongoose.Types.ObjectId(t._id),
// //     name: t.name,
// //     status: t.status,
// //     termStart: new Date(t.termStart),
// //     termEnd: new Date(t.termEnd),
// //     teachingStart: new Date(t.teachingStart),
// //     teachingEnd: new Date(t.teachingEnd),
// //     advisingDeadline: new Date(t.advisingDeadline),
// //     scheduleSwapDeadline: new Date(t.scheduleSwapDeadline),
// //   }));

// //   const terms = await AcademicTerm.insertMany(termPayloads);
// //   console.log(`Inserted ${terms.length} academic term(s)`);

// //   const termMap = {};
// //   academicTermData.forEach((t, i) => {
// //     termMap[t._id] = terms[i]._id;
// //   });
// //   return termMap;
// // }

// // /**
// //  * 6. Course Offerings
// //  */
// // async function seedCourseOfferings(termMap, adminMap) {
// //   const allCourses = await Course.find({}, 'courseCode _id').lean();
// //   const courseCodeMap = {};
// //   allCourses.forEach((c) => {
// //     courseCodeMap[c.courseCode] = c._id;
// //   });

// //   const offeringPayloads = courseOfferingData.map((o) => {
// //     const courseId = courseCodeMap[o.courseCode];
// //     if (!courseId) {
// //       console.warn(`Course not found for code "${o.courseCode}" – skipping offering`);
// //       return null;
// //     }
// //     return {
// //       _id: new mongoose.Types.ObjectId(o._id),
// //       course: courseId,
// //       term: termMap[o.termId] || new mongoose.Types.ObjectId(o.termId),
// //       instructors: o.instructors,
// //       eligibleGroups: o.eligibleGroups,
// //       publicationStatus: o.publicationStatus,
// //       createdBy: adminMap[o.createdBy] || new mongoose.Types.ObjectId(o.createdBy),
// //     };
// //   }).filter(Boolean);

// //   const offerings = await CourseOffering.insertMany(offeringPayloads);
// //   console.log(`Inserted ${offerings.length} course offerings`);

// //   const offeringMap = {};
// //   offeringPayloads.forEach((p) => {
// //     offeringMap[p._id.toString()] = p._id;
// //   });
// //   return offeringMap;
// // }

// // /**
// //  * 7. Course Slots
// //  */
// // async function seedCourseSlots(termMap, offeringMap) {
// //   const slotPayloads = courseSlotData.map((s) => {
// //     const offeringId = offeringMap[new mongoose.Types.ObjectId(s.offeringId).toString()];
// //     if (!offeringId) {
// //       console.warn(`No offering found for offeringId "${s.offeringId}" – skipping slot`);
// //       return null;
// //     }
// //     return {
// //       offering: offeringId,
// //       term: termMap[s.termId] || new mongoose.Types.ObjectId(s.termId),
// //       type: s.type,
// //       groupNumber: s.groupNumber,
// //       day: s.day,
// //       startTime: s.startTime,
// //       endTime: s.endTime,
// //       room: s.room,
// //       maxCapacity: s.maxCapacity,
// //       assignedCount: s.assignedCount || 0,
// //     };
// //   }).filter(Boolean);

// //   const slots = await CourseSlot.insertMany(slotPayloads);
// //   console.log(`Inserted ${slots.length} course slots`);
// // }

// // async function seed() {
// //   try {
// //     await mongoose.connect(MONGO_URI);
// //     console.log('Connected to MongoDB');

// //     // 0. Staff Registry First
// //     const staffMap = await seedRegisteredStaff();

// //     // 1. Courses
// //     await seedCourses();

// //     // 2. Advisors (linked to staff)
// //     const advisorMap = await seedAdvisors(staffMap);

// //     // 3. Students
// //     await seedAdvisingStudents(advisorMap);

// //     // 4. Admins & Coordinators (linked to staff)
// //     const adminMap = await seedStaffUsers(staffMap);

// //     // 5. Terms
// //     const termMap = await seedAcademicTerm();

// //     // 6. Offerings
// //     const offeringMap = await seedCourseOfferings(termMap, adminMap);

// //     // 7. Slots
// //     await seedCourseSlots(termMap, offeringMap);

// //     console.log('Seeding complete');
// //     process.exit(0);
// //   } catch (err) {
// //     console.error('Seeding failed:', err);
// //     process.exit(1);
// //   }
// // }

// // seed();
// const mongoose = require('mongoose');
// const path = require('path');
// require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// const { hashPassword } = require('../utils/passwordUtils');

// const User = require('../models/User');
// const Advisor = require('../models/Advisor');
// const Student = require('../models/Student');
// const Course = require('../models/Course');
// const AcademicTerm = require('../models/AcademicTerm');
// const CourseOffering = require('../models/CourseOffering');
// const CourseSlot = require('../models/CourseSlot');
// const RegisteredStaff = require('../models/RegisteredStaff');

// const courses = require('./data/course.json');
// const advisors = require('./data/advisors.json');
// const advisingStudents = require('./data/advisingStudents.json');
// const administratorData = require('./data/administrator.json');
// const coordinatorData = require('./data/coordinator.json');
// const registeredStaffData = require('./data/registeredStaff.json');
// const academicTermData = require('./data/academicTerm.json');
// const courseOfferingData = require('./data/courseOffering.json');
// const courseSlotData = require('./data/courseSlot.json');

// const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/guc_advising';

// function toValidObjectId(id) {
//   if (!id) return new mongoose.Types.ObjectId();
//   if (mongoose.Types.ObjectId.isValid(id) && String(id).length === 24) {
//     return new mongoose.Types.ObjectId(id);
//   }
//   const hex = Buffer.from(String(id)).toString('hex').padEnd(24, '0').slice(0, 24);
//   return new mongoose.Types.ObjectId(hex);
// }

// /**
//  * Clean existing collections directly to guarantee a fresh slate
//  */
// async function clearDatabase() {
//   const models = [
//     User,
//     Advisor,
//     Student,
//     Course,
//     AcademicTerm,
//     CourseOffering,
//     CourseSlot,
//     RegisteredStaff,
//   ];

//   // await Promise.all(models.map((model) => model.deleteMany({})));
//   for (const model of models) {
//     await model.deleteMany({}, { session: null });
//   }
// }

// /**
//  * 0. Registered Staff
//  */
// async function seedRegisteredStaff() {
//   const cleaned = registeredStaffData.map(({ _id, name, fullName, ...rest }) => ({
//     ...rest,
//     fullName: fullName || name,
//   }));
//   const inserted = await RegisteredStaff.insertMany(cleaned);

//   const staffMap = {};
//   inserted.forEach((s) => {
//     if (s.email) {
//       staffMap[s.email.toLowerCase()] = s._id;
//     }
//   });
//   return staffMap;
// }

// /**
//  * 1. Courses
//  * Cleans duplicates by courseCode and maps legacy field names / enums
//  */
// async function seedCourses() {
//   const majorMapping = {
//     CSEN: 'CS',
//     DMET: 'DMET',
//     BOTH: 'BOTH',
//     CS: 'CS',
//   };

//   const seenCodes = new Set();
//   const cleaned = [];

//   for (const item of courses) {
//     const { _id, major, creditHours, credits, credit_hours, courseCode, ...rest } = item;

//     // Deduplicate array items if course.json contains duplicates
//     if (!courseCode || seenCodes.has(courseCode)) continue;
//     seenCodes.add(courseCode);

//     const resolvedCreditHours = creditHours ?? credits ?? credit_hours ?? 6;
//     const resolvedMajor = majorMapping[major] || 'BOTH';

//     cleaned.push({
//       ...rest,
//       courseCode,
//       major: resolvedMajor,
//       creditHours: Number(resolvedCreditHours),
//     });
//   }

//   await Course.insertMany(cleaned);
//   console.log(`Inserted ${cleaned.length} unique courses`);
// }

// /**
//  * 2. Advisors
//  */
// async function seedAdvisors(staffMap) {
//   const userPayloads = await Promise.all(
//     advisors.map(async (a) => ({
//       fullName: a.fullName || a.name,
//       email: a.email.toLowerCase(),
//       password: await hashPassword(a.password),
//       role: a.role,
//       status: a.status || 'ACTIVE',
//       registeredStaff: staffMap[a.email.toLowerCase()] || null,
//     }))
//   );

//   const users = await User.insertMany(userPayloads);

//   const advisorDocs = await Advisor.insertMany(
//     users.map((u) => ({ user: u._id, status: 'ACTIVE' }))
//   );

//   const advisorMap = {};
//   users.forEach((u, i) => {
//     advisorMap[u.email] = advisorDocs[i]._id;
//   });
//   return advisorMap;
// }

// /**
//  * 3. Advising Students
//  */
// async function seedAdvisingStudents(advisorMap) {
//   const userPayloads = await Promise.all(
//     advisingStudents.map(async (s) => ({
//       fullName: s.fullName || s.name,
//       email: s.email.toLowerCase(),
//       password: await hashPassword(s.password),
//       role: s.role,
//       status: s.status || 'ACTIVE',
//     }))
//   );

//   const users = await User.insertMany(userPayloads);

//   const studentDocs = users.map((u, i) => {
//     const s = advisingStudents[i];
//     const advisorId = advisorMap[s.advisorEmail?.toLowerCase()];
//     return {
//       user: u._id,
//       studentId: s.studentId,
//       studentType: s.studentType,
//       faculty: s.faculty,
//       major: s.major,
//       studyGroup: s.studyGroup,
//       currentSemester: s.currentSemester,
//       gpa: s.gpa,
//       academicStanding: s.academicStanding,
//       enrollmentStatus: s.enrollmentStatus,
//       advisor: advisorId || null,
//     };
//   });

//   await Student.insertMany(studentDocs);
// }

// /**
//  * 4. Administrator & Coordinator
//  */
// async function seedStaffUsers(staffMap) {
//   const allStaff = [...administratorData, ...coordinatorData];

//   const userPayloads = await Promise.all(
//     allStaff.map(async (s) => ({
//       _id: s._id ? toValidObjectId(s._id) : undefined,
//       fullName: s.fullName || s.name,
//       email: s.email.toLowerCase(),
//       password: await hashPassword(s.password),
//       role: s.role,
//       status: s.status || 'ACTIVE',
//       registeredStaff: staffMap[s.email.toLowerCase()] || null,
//     }))
//   );

//   const users = await User.insertMany(userPayloads);

//   const adminMap = {};
//   administratorData.forEach((a) => {
//     const user = users.find((u) => u.email === a.email.toLowerCase());
//     if (user) {
//       if (a._id) adminMap[a._id] = user._id;
//       adminMap[user._id.toString()] = user._id;
//     }
//   });
//   return adminMap;
// }

// /**
//  * 5. Academic Term
//  */
// async function seedAcademicTerm() {
//   const termPayloads = academicTermData.map((t) => ({
//     _id: toValidObjectId(t._id),
//     name: t.name,
//     status: t.status,
//     termStart: new Date(t.termStart),
//     termEnd: new Date(t.termEnd),
//     teachingStart: new Date(t.teachingStart),
//     teachingEnd: new Date(t.teachingEnd),
//     advisingDeadline: new Date(t.advisingDeadline),
//     scheduleSwapDeadline: new Date(t.scheduleSwapDeadline),
//   }));

//   const terms = await AcademicTerm.insertMany(termPayloads);

//   const termMap = {};
//   academicTermData.forEach((t, i) => {
//     const objId = terms[i]._id;
//     if (t._id) termMap[t._id] = objId;
//     termMap[objId.toString()] = objId;
//   });
//   return termMap;
// }

// /**
//  * 6. Course Offerings
//  */
// async function seedCourseOfferings(termMap, adminMap) {
//   const allCourses = await Course.find({}, 'courseCode _id').lean();
//   const courseCodeMap = {};
//   allCourses.forEach((c) => {
//     courseCodeMap[c.courseCode] = c._id;
//   });

//   const offeringPayloads = courseOfferingData
//     .map((o) => {
//       const courseId = courseCodeMap[o.courseCode];
//       if (!courseId) return null;

//       const termId = termMap[o.termId] || toValidObjectId(o.termId);
//       const createdById = adminMap[o.createdBy] || toValidObjectId(o.createdBy);

//       return {
//         _id: toValidObjectId(o._id),
//         course: courseId,
//         term: termId,
//         instructors: o.instructors,
//         eligibleGroups: o.eligibleGroups,
//         publicationStatus: o.publicationStatus,
//         createdBy: createdById,
//       };
//     })
//     .filter(Boolean);

//   const offerings = await CourseOffering.insertMany(offeringPayloads);

//   const offeringMap = {};
//   courseOfferingData.forEach((o, i) => {
//     const insertedObjId = offerings[i]._id;
//     if (o._id) offeringMap[o._id] = insertedObjId;
//     offeringMap[insertedObjId.toString()] = insertedObjId;
//   });
//   return offeringMap;
// }

// /**
//  * 7. Course Slots
//  */
// async function seedCourseSlots(termMap, offeringMap) {
//   const slotPayloads = courseSlotData
//     .map((s) => {
//       const offeringId = offeringMap[s.offeringId] || toValidObjectId(s.offeringId);
//       const termId = termMap[s.termId] || toValidObjectId(s.termId);

//       if (!offeringId) return null;
//       return {
//         _id: s._id ? toValidObjectId(s._id) : undefined,
//         offering: offeringId,
//         term: termId,
//         type: s.type,
//         groupNumber: s.groupNumber,
//         day: s.day,
//         startTime: s.startTime,
//         endTime: s.endTime,
//         room: s.room,
//         maxCapacity: s.maxCapacity,
//         assignedCount: s.assignedCount || 0,
//       };
//     })
//     .filter(Boolean);

//   await CourseSlot.insertMany(slotPayloads);
// }

// async function seed() {
//   try {
//     if (mongoose.connection.readyState === 0) {
//       await mongoose.connect(process.env.MONGO_URI || MONGO_URI);
//     }

//     // Explicitly delete all documents across models before seeding
//     await clearDatabase();

//     const staffMap = await seedRegisteredStaff();
//     await seedCourses();
//     const advisorMap = await seedAdvisors(staffMap);
//     await seedAdvisingStudents(advisorMap);
//     const adminMap = await seedStaffUsers(staffMap);
//     const termMap = await seedAcademicTerm();
//     const offeringMap = await seedCourseOfferings(termMap, adminMap);
//     await seedCourseSlots(termMap, offeringMap);

//     console.log('--- DB Seeding Completed Successfully ---');
//   } catch (err) {
//     console.error('Seeding failed:', err);
//     throw err;
//   }
// }

// if (require.main === module) {
//   seed().then(() => mongoose.connection.close());
// }

// module.exports = seed;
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
const RegisteredStaff = require('../models/RegisteredStaff');

const courses = require('./data/course.json');
const advisors = require('./data/advisors.json');
const advisingStudents = require('./data/advisingStudents.json');
const administratorData = require('./data/administrator.json');
const coordinatorData = require('./data/coordinator.json');
const registeredStaffData = require('./data/registeredStaff.json');
const academicTermData = require('./data/academicTerm.json');
const courseOfferingData = require('./data/courseOffering.json');
const courseSlotData = require('./data/courseSlot.json');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/guc_advising';

async function clearDatabase() {
  if (process.env.NODE_ENV === 'production') {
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
function toValidObjectId(id) {
  if (!id) return new mongoose.Types.ObjectId();
  if (mongoose.Types.ObjectId.isValid(id) && String(id).length === 24) {
    return new mongoose.Types.ObjectId(id);
  }
  const hex = Buffer.from(String(id)).toString('hex').padEnd(24, '0').slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

async function clearDatabase() {
  const models = [
    User,
    Advisor,
    Student,
    Course,
    AcademicTerm,
    CourseOffering,
    CourseSlot,
    RegisteredStaff,
  ];

  for (const model of models) {
    await model.deleteMany({});
  }
}

async function seedRegisteredStaff() {
  const cleaned = registeredStaffData.map(({ _id, name, fullName, ...rest }) => ({
    ...rest,
    fullName: fullName || name,
  }));
  const inserted = await RegisteredStaff.insertMany(cleaned);

  const staffMap = {};
  inserted.forEach((s) => {
    if (s.email) {
      staffMap[s.email.toLowerCase()] = s._id;
    }
  });
  return staffMap;
}

async function seedCourses() {
  const majorMapping = {
    CSEN: 'CS',
    DMET: 'DMET',
    BOTH: 'BOTH',
    CS: 'CS',
  };

  const seenCodes = new Set();
  const cleaned = [];

  for (const item of courses) {
    const { _id, major, creditHours, credits, credit_hours, courseCode, ...rest } = item;

    if (!courseCode || seenCodes.has(courseCode)) continue;
    seenCodes.add(courseCode);

    const resolvedCreditHours = creditHours ?? credits ?? credit_hours ?? 6;
    const resolvedMajor = majorMapping[major] || 'BOTH';

    cleaned.push({
      ...rest,
      courseCode,
      major: resolvedMajor,
      creditHours: Number(resolvedCreditHours),
    });
  }

  await Course.insertMany(cleaned);
}

async function seedAdvisors(staffMap) {
  const userPayloads = await Promise.all(
    advisors.map(async (a) => ({
      fullName: a.fullName || a.name,
      email: a.email.toLowerCase(),
      password: await hashPassword(a.password),
      role: a.role,
      status: a.status || 'ACTIVE',
      registeredStaff: staffMap[a.email.toLowerCase()] || null,
    }))
  );

  const users = await User.insertMany(userPayloads);

  const advisorDocs = await Advisor.insertMany(
    users.map((u) => ({ user: u._id, status: 'ACTIVE' }))
  );

  const advisorMap = {};
  users.forEach((u, i) => {
    advisorMap[u.email] = advisorDocs[i]._id;
  });
  return advisorMap;
}

async function seedAdvisingStudents(advisorMap) {
  const userPayloads = await Promise.all(
    advisingStudents.map(async (s) => ({
      fullName: s.fullName || s.name,
      email: s.email.toLowerCase(),
      password: await hashPassword(s.password),
      role: s.role,
      status: s.status || 'ACTIVE',
    }))
  );

  const users = await User.insertMany(userPayloads);

  const studentDocs = users.map((u, i) => {
    const s = advisingStudents[i];
    const advisorId = advisorMap[s.advisorEmail?.toLowerCase()];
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

  await Student.insertMany(studentDocs);
}

async function seedStaffUsers(staffMap) {
  const allStaff = [...administratorData, ...coordinatorData];

  const userPayloads = await Promise.all(
    allStaff.map(async (s) => ({
      _id: s._id ? toValidObjectId(s._id) : undefined,
      fullName: s.fullName || s.name,
      email: s.email.toLowerCase(),
      password: await hashPassword(s.password),
      role: s.role,
      status: s.status || 'ACTIVE',
      registeredStaff: staffMap[s.email.toLowerCase()] || null,
    }))
  );

  const users = await User.insertMany(userPayloads);

  const adminMap = {};
  administratorData.forEach((a) => {
    const user = users.find((u) => u.email === a.email.toLowerCase());
    if (user) {
      if (a._id) adminMap[a._id] = user._id;
      adminMap[user._id.toString()] = user._id;
    }
  });
  return adminMap;
}

async function seedAcademicTerm() {
  const termPayloads = academicTermData.map((t) => ({
    _id: toValidObjectId(t._id),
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

  const termMap = {};
  academicTermData.forEach((t, i) => {
    const objId = terms[i]._id;
    if (t._id) termMap[t._id] = objId;
    termMap[objId.toString()] = objId;
  });
  return termMap;
}

async function seedCourseOfferings(termMap, adminMap) {
  const allCourses = await Course.find({}, 'courseCode _id').lean();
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
  const offeringPayloads = courseOfferingData
    .map((o) => {
      const courseId = courseCodeMap[o.courseCode];
      if (!courseId) return null;

      const termId = termMap[o.termId] || toValidObjectId(o.termId);
      const createdById = adminMap[o.createdBy] || toValidObjectId(o.createdBy);

      return {
        _id: toValidObjectId(o._id),
        course: courseId,
        term: termId,
        instructors: o.instructors,
        eligibleGroups: o.eligibleGroups,
        publicationStatus: o.publicationStatus,
        createdBy: createdById,
      };
    })
    .filter(Boolean);

  const offerings = await CourseOffering.insertMany(offeringPayloads);

  const offeringMap = {};
  courseOfferingData.forEach((o, i) => {
    const insertedObjId = offerings[i]._id;
    if (o._id) offeringMap[o._id] = insertedObjId;
    offeringMap[insertedObjId.toString()] = insertedObjId;
  });
  return offeringMap;
}

async function seedCourseSlots(termMap, offeringMap) {
  const slotPayloads = courseSlotData
    .map((s) => {
      const offeringId = offeringMap[s.offeringId] || toValidObjectId(s.offeringId);
      const termId = termMap[s.termId] || toValidObjectId(s.termId);

      if (!offeringId) return null;
      return {
        _id: s._id ? toValidObjectId(s._id) : undefined,
        offering: offeringId,
        term: termId,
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

  await CourseSlot.insertMany(slotPayloads);
}

async function seed() {
  try {
    console.log('MONGO_URI =', JSON.stringify(process.env.MONGO_URI));
console.log('Using:', MONGO_URI);
    await clearDatabase();

    // 0. Wipe existing data
    await clearDatabase();

    const staffMap = await seedRegisteredStaff();
    await seedCourses();
    const advisorMap = await seedAdvisors(staffMap);
    await seedAdvisingStudents(advisorMap);
    const adminMap = await seedStaffUsers(staffMap);
    const termMap = await seedAcademicTerm();
    const offeringMap = await seedCourseOfferings(termMap, adminMap);
    await seedCourseSlots(termMap, offeringMap);
  } catch (err) {
    console.error('Seeding failed:', err);
    throw err;
  }
}

if (require.main === module) {
  const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/guc_advising';
  mongoose.connect(MONGO_URI).then(async () => {
    await seed();
    await mongoose.connection.close();
  });
}

module.exports = seed;