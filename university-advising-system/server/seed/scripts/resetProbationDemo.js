// Requirements: 118 — demo data helper

const mongoose = require('mongoose');
const User = require('../../models/User');
const Student = require('../../models/Student');
const AcademicTerm = require('../../models/AcademicTerm');
const Notification = require('../../models/Notification');
const config = require('../../config/env');

/**
 * Req. 118 demo helper — undo one term's probation evaluation so the warning
 * can be demonstrated repeatedly.
 *
 * It reverts, for the target student only:
 *   - the `academicStandingHistory` entry written for the term,
 *   - the per-channel `probationWarning` delivery pointers,
 *   - the `PROBATION_WARNING` notifications created by that evaluation,
 * and clears the term's `probationEvaluatedAt` / `probationEvaluatedCount`.
 *
 * The seeded prior term (Summer 2026 for Sara) is never touched.
 *
 * Usage:
 *   node seed/scripts/resetProbationDemo.js
 *   node seed/scripts/resetProbationDemo.js --term "Winter 2026" --email sara.hassan@student.guc.edu.eg
 */

const DEFAULTS = {
  term: 'Winter 2026',
  email: 'salma.elghroury@student.guc.edu.eg',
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
  console.log(`Connected. Resetting "${termName}" for ${email}...`);

  const term = await AcademicTerm.findOne({
    name: { $regex: `^${escapeRegex(termName).replace(/\s+/g, '\\s+')}$`, $options: 'i' },
  });
  if (!term) throw new Error(`Academic term not found: ${termName}`);

  const user = await User.findOne({ email }).select('_id email');
  if (!user) throw new Error(`User not found: ${email}`);

  const student = await Student.findOne({ user: user._id });
  if (!student) throw new Error(`Student record not found for ${email}`);

  const beforeHistory = (student.academicStandingHistory || []).length;

  student.academicStandingHistory = (student.academicStandingHistory || []).filter(
    (entry) => String(entry.termName || '').toLowerCase() !== term.name.toLowerCase()
  );
  student.probationWarning = {
    email: { lastTermOrdinal: null, lastSentAt: null, lastTerm: null, lastTermName: null },
    notification: { lastTermOrdinal: null, lastSentAt: null },
    streakStartOrdinal: null,
  };
  await student.save();

  const termUpdate = await AcademicTerm.updateOne(
    { _id: term._id },
    { $set: { probationEvaluatedAt: null, probationEvaluatedCount: 0 } }
  );

  const notifications = await Notification.deleteMany({
    userId: user._id,
    type: 'PROBATION_WARNING',
  });

  const afterHistory = student.academicStandingHistory.map(
    (entry) => `${entry.termName} (${entry.termOrdinal}) = ${entry.standing}`
  );

  console.log(`Ledger entries removed for ${term.name}: ${beforeHistory - afterHistory.length}`);
  console.log(`Term stamp cleared: ${termUpdate.modifiedCount > 0 ? 'yes' : 'already clear'}`);
  console.log(`PROBATION_WARNING notifications removed: ${notifications.deletedCount}`);
  console.log(`Remaining ledger: ${afterHistory.length ? afterHistory.join('; ') : '(empty)'}`);
  console.log(`\nReady. Re-run POST /api/probation/evaluate { "term": "${term.name}" } to send the warning again.`);
}

reset()
  .catch((err) => {
    console.error('FAILED:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });