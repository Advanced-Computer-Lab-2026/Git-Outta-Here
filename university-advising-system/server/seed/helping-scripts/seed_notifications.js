const mongoose = require('mongoose');
const User = require('../../models/User');
const Notification = require('../../models/Notification');
const config = require('../../config/env');

async function seed() {
  try {
    const uri = config.MONGO_URI;
    await mongoose.connect(uri);
    console.log('Connected to MongoDB for seeding...');
    console.log('MONGO_URI =', JSON.stringify(uri));

    // Use the test student created in seed_profiles.js
    const student = await User.findOne({ email: 'test.student@student.guc.edu.eg' });
    if (!student) {
      throw new Error('Test student not found. Please run seed_profiles.js first.');
    }

    // Clear existing notifications for this user
    await Notification.deleteMany({ userId: student._id });

    // Create a mix of read and unread notifications
    await Notification.insertMany([
      {
        userId: student._id,
        type: 'ACADEMIC',
        title: 'Registration Open',
        message: 'Course registration for the next semester is now open.',
        isRead: false,
        createdAt: new Date()
      },
      {
        userId: student._id,
        type: 'SYSTEM',
        title: 'Profile Updated',
        message: 'Your academic standing has been updated to GOOD.',
        isRead: false,
        createdAt: new Date()
      },
      {
        userId: student._id,
        type: 'ADVISING',
        title: 'Advisor Message',
        message: 'Your advisor has requested a meeting.',
        isRead: true,
        createdAt: new Date(Date.now() - 86400000) // 1 day ago
      }
    ]);

    console.log(`✅ Seed successful: Created 3 notifications for ${student.email}.`);
    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  }
}

seed();
