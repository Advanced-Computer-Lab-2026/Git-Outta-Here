const mongoose = require('mongoose');
const config = require('../../config/env');
const User = require('../../models/User');
const Student = require('../../models/Student');
const Course = require('../../models/Course');
const AcademicRecord = require('../../models/AcademicRecord');
const { hashPassword } = require('../../utils/passwordUtils');

const transcriptFixtures = require('../data/transcripts.json');
const courseFixtures = require('../data/course.json');
const studentFixtures = [
  ...require('../data/advisingStudents.json'),
  ...require('../data/normalStudents.json'),
];

async function ensureStudent(email) {
  const fixture = studentFixtures.find((student) => student.email === email);
  if (!fixture) {
    throw new Error(`No student profile fixture found for ${email}.`);
  }

  const hashedPassword = await hashPassword(fixture.password);
  const user = await User.findOneAndUpdate(
    { email },
    {
      $setOnInsert: {
        fullName: fixture.fullName,
        email,
        password: hashedPassword,
        role: fixture.role,
        status: fixture.status,
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  const student = await Student.findOneAndUpdate(
    { user: user._id },
    {
      $setOnInsert: {
        user: user._id,
        studentId: fixture.studentId,
        studentType: fixture.studentType,
        faculty: fixture.faculty,
        major: fixture.major,
        currentSemester: fixture.currentSemester,
        studyGroup: fixture.studyGroup,
        gpa: fixture.gpa,
        academicStanding: fixture.academicStanding,
        enrollmentStatus: fixture.enrollmentStatus,
        advisingReason: fixture.advisingReason,
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  return student;
}

async function ensureCourse(courseCode) {
  const fixture = courseFixtures.find((course) => course.courseCode === courseCode);
  if (!fixture) {
    throw new Error(`No course fixture found for ${courseCode}.`);
  }

  return Course.findOneAndUpdate(
    { courseCode },
    { $setOnInsert: fixture },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

async function seed() {
  try {
    await mongoose.connect(config.MONGO_URI);
    let insertedRecords = 0;

    for (const { studentEmail, records } of transcriptFixtures) {
      const student = await ensureStudent(studentEmail);

      for (const record of records) {
        const course = await ensureCourse(record.courseCode);
        const result = await AcademicRecord.updateOne(
          {
            student: student._id,
            course: course._id,
            academicYear: record.academicYear,
            termSeason: record.termSeason,
          },
          {
            $set: {
              semester: record.semester,
              status: record.status,
              grade: record.grade,
            },
          },
          { upsert: true, runValidators: true }
        );
        if (result.upsertedCount > 0) insertedRecords += 1;
      }
    }

    console.log(
      `Seeded transcript records for ${transcriptFixtures.length} students (${insertedRecords} new records).`
    );
  } catch (err) {
    console.error('Transcript seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
