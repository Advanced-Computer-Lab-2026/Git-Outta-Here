const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const User = require('../../models/User');
const Student = require('../../models/Student');
const { hashPassword } = require('../../utils/passwordUtils');
const { JWT_SECRET } = require('../../config/env');
const jwt = require('jsonwebtoken');


async function seed() {
  try {
    // Connect to MongoDB - adjust URI if different
    const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/guc_advising';
    await mongoose.connect(uri);
    console.log('Connected to MongoDB for seeding...');
    console.log('MONGO_URI =', JSON.stringify(uri));

    const testEmails = ['test.student@student.guc.edu.eg', 'test.advisor@guc.edu.eg'];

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

    const advisorUser = await User.create({
      fullName: 'Advisor Test',
      email: 'test.advisor@guc.edu.eg',
      password: hashedPassword,
      role: 'ADVISOR',
      status: 'ACTIVE'
    });

    const studentUser = await User.create({
      fullName: 'Student Test',
      email: 'test.student@student.guc.edu.eg',
      password: hashedPassword,
      role: 'STUDENT',
      status: 'ACTIVE'
    });

    await Student.create({
      user: studentUser._id,
      studentId: 'S12345',
      studentType: 'NORMAL',
      major: 'CS',
      currentSemester: 4,
      academicStanding: 'GOOD_ACADEMIC_STANDING',
      advisor: advisorUser._id,
      enrollmentStatus: 'ACTIVE'
    });

    console.log('✅ Seed successful.');

    // Use the secret that the server is ACTUALLY using
    const secret = process.env.JWT_SECRET || JWT_SECRET;

    const studentToken = jwt.sign(
      { id: studentUser._id.toString(), email: studentUser.email, role: studentUser.role },
      secret,
      { expiresIn: '1h' }
    );
    const advisorToken = jwt.sign(
      { id: advisorUser._id.toString(), email: advisorUser.email, role: advisorUser.role },
      secret,
      { expiresIn: '1h' }
    );

    console.log('\n--------------------------------------------------');
    console.log(`STUDENT_TOKEN="${studentToken}"`);
    console.log(`ADVISOR_TOKEN="${advisorToken}"`);
    console.log('--------------------------------------------------');

    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  }
}

seed();