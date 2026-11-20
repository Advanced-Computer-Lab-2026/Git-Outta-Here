// Requirements: none — demo data helper

const mongoose = require('mongoose');
const config = require('../../config/env');
const User = require('../../models/User');
const Student = require('../../models/Student');
const { hashPassword } = require('../../utils/password');

async function seed() {
  try {
    await mongoose.connect(config.MONGO_URI);
    console.log('Connected to MongoDB for seeding...');

    const password = 'Password123!';
    const hashedPassword = await hashPassword(password);

    const studentUser = await User.findOneAndUpdate(
      { email: 'rana.abdelrazek@student.guc.edu.eg' },
      {
        $set: {
          fullName: 'Rana Walid',
          password: hashedPassword,
          role: 'STUDENT',
          status: 'ACTIVE',
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    await Student.findOneAndUpdate(
      { user: studentUser._id },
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

    console.log('✅ Seed successful.');
  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();