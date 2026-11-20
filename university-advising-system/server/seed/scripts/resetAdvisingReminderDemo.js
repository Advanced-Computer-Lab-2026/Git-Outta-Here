// Requirements: 121 — demo data helper

const mongoose = require('mongoose');
const User = require('../../models/User');
const Student = require('../../models/Student');
const AcademicTerm = require('../../models/AcademicTerm');
const Notification = require('../../models/Notification');
const config = require('../../config/env');

/**
 * Req. 121 demo helper — reset the advising-deadline reminder demo so the
 * mail + in-app notification can be demonstrated repeatedly.
 *
 * It reverts, for the target student only:
 *   - the per-channel `advisingReminder` delivery pointers (email / notification),
 *   - the `ADVISOR_DEADLINE_REMINDER` notifications created by the evaluation,
 *   - the open advising workflow status (restores the pre-demo 'Not Started').
 *
 * The seeded advising student (Sara Hassan) owns the open workflow and the
 * target academic term carries an advising deadline inside the reminder lead
 * window, so the server scheduler sends the reminder shortly after boot.
 *
 * Usage:
 *   node seed/scripts/resetAdvisingReminderDemo.js
 *   node seed/scripts/resetAdvisingReminderDemo.js --term "Winter 2026" --email sara.hassan@student.guc.edu.eg
 */

const DEFAULTS = {
  term: 'Winter 2026',
  email: 'sara.hassan@student.guc.edu.eg',
};

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  return value && !value.startsWith('--') ? value : null;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function reset() {
  const termName = readArg('--term') || DEFAULTS.term;
  const email = (readArg('--email') || DEFAULTS.email).toLowerCase();

  await mongoose.connect(config.MONGO_URI);
  console.log(`Connected. Resetting advising reminders for "${termName}" / ${email}...`);

  const term = await AcademicTerm.findOne({
    name: { $regex: `^${escapeRegex(termName).replace(/\s+/g, '\\s+')}$`, $options: 'i' },
  });
  if (!term) throw new Error(`Academic term not found: ${termName}`);

  const user = await User.findOne({ email }).select('_id email');
  if (!user) throw new Error(`User not found: ${email}`);

  const student = await Student.findOne({ user: user._id });
  if (!student) throw new Error(`Student record not found for ${email}`);

  student.advisingReminder = {
    email: { lastTerm: null, lastSentAt: null },
    notification: { lastTerm: null, lastSentAt: null },
  };
  student.workflowStatus = 'Not Started';
  student.blockingStep = 'Draft not created by advisor';
  await student.save();

  const notifications = await Notification.deleteMany({
    userId: user._id,
    type: 'ADVISOR_DEADLINE_REMINDER',
  });

  console.log(`Open workflow restored: yes`);
  console.log(`Advising reminder pointers cleared: yes`);
  console.log(`ADVISOR_DEADLINE_REMINDER notifications removed: ${notifications.deletedCount}`);
  console.log(`\nReady. Re-run POST /api/schedules/reminders/evaluate { "term": "${term.name}" } to send the reminder again.`);
}

reset()
  .catch((err) => {
    console.error('FAILED:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
