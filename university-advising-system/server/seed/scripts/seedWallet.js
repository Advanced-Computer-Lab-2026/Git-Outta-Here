// Requirements: 89 — demo data helper

const mongoose = require('mongoose');
const config = require('../../config/env');
const User = require('../../models/User');
const Student = require('../../models/Student');
const Wallet = require('../../models/Wallet');
const WalletTransaction = require('../../models/WalletTransaction');

async function seedWallet() {
  try {
    const MONGO_URI = config.MONGO_URI;
    console.log('Connecting to:', MONGO_URI);
    await mongoose.connect(MONGO_URI);
    console.log('DB Connected!');

    // 1. Create a dummy User
    let user = await User.findOne({ email: 'test_student@student.guc.edu.eg' });
    if (!user) {
      user = await User.create({
        fullName: 'Test Student',
        email: 'test_student@student.guc.edu.eg',
        password: 'password123', // usually hashed, but mock for now
        role: 'STUDENT'
      });
      console.log('Created User');
    }

    // 2. Create a dummy Student record
    const testStudentId = 'mock-student-123';
    let student = await Student.findOne({ studentId: testStudentId });
    if (!student) {
      student = await Student.create({
        user: user._id,
        studentId: testStudentId,
        studentType: 'ADVISING',
        faculty: 'MET',
        major: 'CS',
        currentSemester: 5,
        studyGroup: 5,
        gpa: 2.5,
        academicStanding: 'PROBATION'
      });
      console.log('Created Student');
    }

    // 3. Create a Wallet for this student
    let wallet = await Wallet.findOne({ student: user._id });
    if (!wallet) {
      wallet = await Wallet.create({
        student: user._id,
        balance: 3000
      });
      console.log('Created Wallet');
    }

    // 4. Create some Wallet Transactions
    const txCount = await WalletTransaction.countDocuments({ wallet: wallet._id });
    if (txCount === 0) {
      await WalletTransaction.create([
        {
          wallet: wallet._id,
          amount: 5000,
          type: 'payment',
          relatedRequest: 'Initial Deposit',
          resultingBalance: 5000,
          createdAt: new Date(Date.now() - 5 * 86400000)
        },
        {
          wallet: wallet._id,
          amount: 2000,
          type: 'debit',
          relatedRequest: 'Req-99: Repeat Course',
          resultingBalance: 3000,
          createdAt: new Date(Date.now() - 2 * 86400000)
        }
      ]);
      console.log('Created Wallet Transactions');
    }

    console.log('Seed completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding data:', error);
    process.exit(1);
  }
}

seedWallet();
