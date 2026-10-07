const mongoose = require('mongoose');
const config = require('../../config/env');
const User = require('../../models/User');
const Student = require('../../models/Student');
const { hashPassword } = require('../../utils/passwordUtils');


async function seed() {
  try {
    // Connect to MongoDB - adjust URI if different
    const uri = config.MONGO_URI;
    await mongoose.connect(uri);
    console.log('Connected to MongoDB for seeding...');
    console.log('MONGO_URI =', JSON.stringify(uri));

    const testEmails = ['rodaina.seliman@student.guc.edu.eg'];

    // Delete existing test records to ensure clean state
    const usersToDelete = await User.find({ email: { $in: testEmails } });
    const userIds = usersToDelete.map(u => u._id);
    console.log('Deleting existing test users and students...');
    console.log('Users to delete:', usersToDelete.map(u => u.email));
    console.log('Students to delete:', usersToDelete.map(u => u.studentId));
    await User.deleteMany({ email: { $in: testEmails } });
    await Student.deleteMany({ user: { $in: userIds } });

    const password = 'Password123!';
    const hashedPassword = await hashPassword(password);

    const studentUser = await User.create({
      fullName: 'Rodaina Soliman',
      email: 'rodaina.seliman@student.guc.edu.eg',
      password: hashedPassword,
      role: 'STUDENT',
      status: 'ACTIVE'
    });

    await Student.create({
      user: studentUser._id,
      studentId: 'S12435',
      studentType: 'NORMAL',
      major: 'CS',
      currentSemester: 5,
      studyGroup: 5,
      academicStanding: 'GOOD_ACADEMIC_STANDING',
      advisor: null,
      enrollmentStatus: 'ACTIVE'
    });

    console.log('✅ Seed successful.');

    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  }
}

seed();