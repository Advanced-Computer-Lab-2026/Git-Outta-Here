// Requirements: 5, 117–121 — demo data helper

const mongoose = require('mongoose');
const User = require('../../models/User');
const Notification = require('../../models/Notification');
const config = require('../../config/env');

const notificationFixtures = {
  'rana.abdelrazek@student.guc.edu.eg': [
    ['ACADEMIC', 'Course registration is open', 'Registration for the upcoming semester is now open.', false],
    ['SCHEDULE', 'Your schedule is available', 'Your schedule for the current semester is ready to view.', false],
    ['PAYMENT', 'Tuition payment reminder', 'Please review your wallet for any outstanding semester fees.', true],
  ],
  'ahmed.ali@student.guc.edu.eg': [
    ['ADVISING', 'Meet with your advisor', 'Your advisor would like to discuss your course overload request.', false],
    ['GRADUATION_PLAN', 'Degree plan review updated', 'Your advisor has updated the status of your degree plan review.', false],
    ['SCHEDULE', 'Scheduling preference deadline', 'Submit your scheduling preferences before the current advising deadline.', true],
  ],
  'mina.abdelmassih@guc.edu.eg': [
    ['ADVISING', 'New advising student assigned', 'Ahmed Mohamed Ali has been assigned to your advising list.', false],
    ['GRADUATION_PLAN', 'Degree plan review requested', 'An advising student is waiting for a degree plan review.', false],
    ['SCHEDULE', 'Schedule approval needed', 'A student schedule is waiting for your review.', true],
  ],
  'minerva.mcgonagall@guc.edu.eg': [
    ['EXTRA_HOURS', 'Extra-hours request pending', 'An extra-hours request is waiting for coordinator review.', false],
    ['SWAP_REQUEST', 'Schedule change request pending', 'A schedule change request needs your decision.', false],
    ['SYSTEM', 'Advisor assignments updated', 'The advising roster has been updated for the current semester.', true],
  ],
  'albus.dumbledore@guc.edu.eg': [
    ['SYSTEM', 'Academic term configuration', 'Review the academic term dates and registration settings.', false],
    ['SYSTEM', 'User access review', 'Review active user accounts and their assigned roles.', false],
    ['ACADEMIC', 'Course catalog update', 'The course catalog is ready for administrative review.', true],
  ],
};

async function seed() {
  try {
    await mongoose.connect(config.MONGO_URI);
    console.log('Connected to MongoDB for seeding...');

    const emails = Object.keys(notificationFixtures);
    const users = await User.find({ email: { $in: emails } }).select('_id email');
    const usersByEmail = new Map(users.map((user) => [user.email, user]));
    const missingUsers = emails.filter((email) => !usersByEmail.has(email));
    if (missingUsers.length > 0) {
      throw new Error(
        `Missing seeded users: ${missingUsers.join(', ')}. Run seedProfiles.js first.`
      );
    }

    const userIds = users.map((user) => user._id);
    await Notification.deleteMany({
      userId: { $in: userIds },
      'metadata.seed': 'profile-notifications',
    });

    const now = Date.now();
    const notifications = emails.flatMap((email) => {
      const user = usersByEmail.get(email);
      return notificationFixtures[email].map(([type, title, message, isRead], index) => {
        const createdAt = new Date(now - index * 60 * 60 * 1000);
        return {
          userId: user._id,
          type,
          title,
          message,
          isRead,
          readAt: isRead ? createdAt : null,
          metadata: { seed: 'profile-notifications' },
          createdAt,
          updatedAt: createdAt,
        };
      });
    });
    await Notification.insertMany(notifications);

    console.log(`Seeded ${notifications.length} notifications for ${emails.length} roles.`);
  } catch (err) {
    console.error('Notification seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
