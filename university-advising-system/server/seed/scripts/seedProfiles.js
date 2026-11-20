// Requirements: 1, 4 — demo data helper

const mongoose = require('mongoose');
const config = require('../../config/env');
const User = require('../../models/User');
const Student = require('../../models/Student');
const Advisor = require('../../models/Advisor');
const ProcessedSchedule = require('../../models/ProcessedSchedule');
const { hashPassword } = require('../../utils/password');
const jwt = require('jsonwebtoken');
const studentSchedules = require('../data/studentSchedules.json');

const DEMO_PASSWORD = 'Password123!';

async function upsertUser({ fullName, email, role, password = DEMO_PASSWORD }) {
  const hashedPassword = await hashPassword(password);
  return User.findOneAndUpdate(
    { email },
    {
      $set: {
        fullName,
        email,
        password: hashedPassword,
        role,
        status: 'ACTIVE',
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

async function seed() {
  try {
    await mongoose.connect(config.MONGO_URI);
    console.log('Connected to MongoDB for seeding...');

    const advisorUser = await upsertUser({
      fullName: 'Mina Abdelmassih',
      email: 'mina.abdelmassih@guc.edu.eg',
      role: 'ADVISOR',
    });
    const advisor = await Advisor.findOneAndUpdate(
      { user: advisorUser._id },
      { $set: { status: 'ACTIVE' } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    const normalStudentUser = await upsertUser({
      fullName: 'Rana Walid',
      email: 'rana.abdelrazek@student.guc.edu.eg',
      role: 'STUDENT',
    });
    const normalStudent = await Student.findOneAndUpdate(
      { user: normalStudentUser._id },
      {
        $set: {
          studentId: '61-13007',
          studentType: 'NORMAL',
          faculty: 'MET',
          major: 'CS',
          currentSemester: 7,
          studyGroup: 1,
          academicStanding: 'GOOD_ACADEMIC_STANDING',
          advisor: null,
          enrollmentStatus: 'ACTIVE',
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    const normalStudentSchedule = studentSchedules.find(
      (schedule) => schedule.studentEmail === normalStudentUser.email
    );
    if (!normalStudentSchedule) {
      throw new Error(`No weekly schedule fixture found for ${normalStudentUser.email}.`);
    }
    await ProcessedSchedule.findOneAndUpdate(
      { student: normalStudent._id, term: normalStudentSchedule.term },
      {
        $set: {
          studyGroup: String(normalStudent.studyGroup),
          slots: normalStudentSchedule.slots,
          scheduleStatus: normalStudentSchedule.scheduleStatus,
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    const advisingStudentUser = await upsertUser({
      fullName: 'Ahmed Mohamed Ali',
      email: 'ahmed.ali@student.guc.edu.eg',
      role: 'STUDENT',
    });
    await Student.findOneAndUpdate(
      { user: advisingStudentUser._id },
      {
        $set: {
          studentId: '64-10001',
          studentType: 'ADVISING',
          faculty: 'MET',
          major: 'CS',
          currentSemester: 1,
          studyGroup: 1,
          gpa: 3.2,
          academicStanding: 'GOOD_ACADEMIC_STANDING',
          advisor: advisor._id,
          enrollmentStatus: 'ACTIVE',
          advisingReason: 'Overload',
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    const coordinatorUser = await upsertUser({
      fullName: 'Minerva McGonagall',
      email: 'minerva.mcgonagall@guc.edu.eg',
      role: 'COORDINATOR',
      password: 'cordin123',
    });
    const administratorUser = await upsertUser({
      fullName: 'Albus Dumbledore',
      email: 'albus.dumbledore@guc.edu.eg',
      role: 'ADMINISTRATOR',
      password: 'admin123',
    });

    const users = {
      student: normalStudentUser,
      advisingStudent: advisingStudentUser,
      advisor: advisorUser,
      coordinator: coordinatorUser,
      administrator: administratorUser,
    };
    const tokens = Object.fromEntries(
      Object.entries(users).map(([role, user]) => [
        role,
        jwt.sign(
          { id: user._id.toString(), email: user.email, role: user.role },
          config.JWT_SECRET,
          { expiresIn: '1h' }
        ),
      ])
    );

    console.log('Seeded normal and advising students, advisor, coordinator, and administrator.');
    console.log('\n--------------------------------------------------');
    console.log(`STUDENT_TOKEN="${tokens.student}"`);
    console.log(`ADVISING_STUDENT_TOKEN="${tokens.advisingStudent}"`);
    console.log(`ADVISOR_TOKEN="${tokens.advisor}"`);
    console.log(`COORDINATOR_TOKEN="${tokens.coordinator}"`);
    console.log(`ADMINISTRATOR_TOKEN="${tokens.administrator}"`);
    console.log('--------------------------------------------------');
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
