// Requirements: 118 — probation evaluation and warning email

/*
 * Req. 118 — academic probation warnings.
 */

const AcademicTerm = require('../models/AcademicTerm');
const Student = require('../models/Student');
const config = require('../config/env');
const emailService = require('./emailService');
const notificationService = require('./notificationService');
const templates = require('./notificationTemplates');

const PROBATION = 'PROBATION';
const GOOD_STANDING = 'GOOD_ACADEMIC_STANDING';

// Calendar order used by the ordinal. It matches the seeded term dates:
// Spring 2026 (Feb) -> Summer 2026 (Jun) -> Winter 2026 (Sep) -> Spring 2027.
const SEASONS = ['Spring', 'Summer', 'Winter'];
const SEASON_INDEX = Object.freeze({ spring: 0, summer: 1, winter: 2 });

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // every 6 hours
const KICKOFF_DELAY_MS = 30 * 1000; // first pass shortly after boot

let intervalHandle = null;
let kickoffHandle = null;

/**
 * Convert `Term Name` into a monotonically increasing calendar ordinal so
 * consecutive terms differ by exactly 1:
 *
 *   Spring 2026 = 2026*3 + 0 = 6078
 *   Summer 2026 = 2026*3 + 1 = 6079
 *   Winter 2026 = 2026*3 + 2 = 6080
 *   Spring 2027 = 2027*3 + 0 = 6081
 *
 * Returns null when the name is not a valid term name.
 */
function parseTermOrdinal(termName) {
  if (typeof termName !== 'string') return null;

  const match = termName.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match) return null;

  const seasonIndex = SEASON_INDEX[match[1].toLowerCase()];
  const year = Number(match[2]);
  if (seasonIndex === undefined || !Number.isFinite(year)) return null;

  return year * 3 + seasonIndex;
}

/** Inverse of `parseTermOrdinal`, e.g. 6081 -> "Spring 2027". */
function termNameFromOrdinal(ordinal) {
  if (!Number.isFinite(ordinal)) return null;

  const year = Math.floor(ordinal / 3);
  const index = ordinal - year * 3;
  if (index < 0 || index >= SEASONS.length) return null;

  return `${SEASONS[index]} ${year}`;
}

/**
 * Count the consecutive probation terms ending at `currentOrdinal`.
 *
 * A gap in the ledger (no entry for ordinal - 1) breaks the streak even if an
 * older probation entry exists, because the semesters were not consecutive.
 */
function computeProbationStreak(history = [], currentOrdinal) {
  const standings = new Map();
  for (const entry of history || []) {
    if (entry && Number.isFinite(Number(entry.termOrdinal)) && entry.standing) {
      standings.set(Number(entry.termOrdinal), entry.standing);
    }
  }

  let streak = 0;
  let streakStartOrdinal = currentOrdinal;
  let ordinal = currentOrdinal;

  while (standings.get(ordinal) === PROBATION) {
    streak += 1;
    streakStartOrdinal = ordinal;
    ordinal -= 1;
  }

  return {
    streak,
    // The identity of the streak = ordinal of its first probation term.
    streakStartOrdinal: streak > 0 ? streakStartOrdinal : null,
  };
}

/** Replace the entry for the same term ordinal, then keep the ledger sorted. */
function upsertHistoryEntry(history = [], entry) {
  const next = (history || []).filter(
    (item) => item && Number(item.termOrdinal) !== entry.termOrdinal
  );
  next.push(entry);
  next.sort((a, b) => Number(a.termOrdinal) - Number(b.termOrdinal));
  return next;
}

/**
 * True when the given delivery channel still needs a warning for `termOrdinal`.
 *
 */
function isChannelDue(probationWarning, channel, termOrdinal) {
  const last = probationWarning?.[channel]?.lastTermOrdinal;
  if (last === null || last === undefined) return true;
  return Number(last) < Number(termOrdinal);
}

/**
 * True when the stored ledger already says exactly what we would write, so a
 * re-run of the same term does not churn `recordedAt` on every student.
 */
function isSameHistoryEntry(existing, entry) {
  if (!existing) return false;
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return (
    existing.standing === entry.standing &&
    num(existing.gpa) === num(entry.gpa) &&
    (existing.termName || null) === (entry.termName || null)
  );
}

/**
 * Evaluate one student for one term.
 *
 * @param {object}  params
 * @param {object}  params.student  Lean Student doc (user + advisor populated).
 * @param {object}  params.term     Lean/loaded AcademicTerm doc.
 * @param {number}  params.termOrdinal
 * @param {boolean} params.dryRun   Compute only — no writes, no email, no bell.
 */
async function evaluateStudent({ student, term, termOrdinal, dryRun = false }) {
  const user = student.user && typeof student.user === 'object' ? student.user : null;
  const email = user?.email || null;
  const fullName = user?.fullName || 'Student';
  const advisorName = student.advisor?.user?.fullName || null;

  const standing = student.academicStanding === PROBATION ? PROBATION : GOOD_STANDING;
  const gpa = Number.isFinite(Number(student.gpa)) ? Number(student.gpa) : null;

  const entry = {
    term: term._id || null,
    termName: term.name,
    termOrdinal,
    standing,
    gpa,
    recordedAt: new Date(),
  };

  const history = upsertHistoryEntry(student.academicStandingHistory, entry);
  const existing = (student.academicStandingHistory || []).find(
    (item) => item && Number(item.termOrdinal) === termOrdinal
  );
  const { streak, streakStartOrdinal } = computeProbationStreak(history, termOrdinal);

  // Requirement (B): every term from the 2nd consecutive probation term onward
  // produces a fresh warning, once per channel.
  const warning = student.probationWarning || {};
  const needsEmail = streak >= 2 && isChannelDue(warning, 'email', termOrdinal);
  const needsNotification = streak >= 2 && isChannelDue(warning, 'notification', termOrdinal);
  const warningDue = needsEmail || needsNotification;

  const result = {
    studentId: student.studentId,
    email,
    fullName,
    standing,
    gpa,
    streak,
    streakStartOrdinal,
    warningDue,
    warningSent: false,
    notificationCreated: false,
    error: null,
    retryableFailure: false, // blocks the term stamp (email outage, transient bell failure)
    permanentFailure: false, // does NOT block the term stamp (missing user email)
  };

  const recordError = (message, { permanent = false } = {}) => {
    if (!result.error) result.error = message;
    if (permanent) result.permanentFailure = true;
    else result.retryableFailure = true;
  };

  if (dryRun) return result;

  // Record this term's standing (upsert by ordinal) before touching delivery.
  // Skipped when the row is already identical, so re-runs are side-effect free.
  if (!isSameHistoryEntry(existing, entry)) {
    await Student.updateOne(
      { _id: student._id },
      { $set: { academicStandingHistory: history } }
    );
  }

  if (!warningDue) return result;

  const nextTerm = termNameFromOrdinal(termOrdinal + 1);

  // ── Email channel ────────────────────────────────────────────────────────
  if (needsEmail) {
    console.log("[Probation] Sending mail to student: ", fullName);
    if (!email) {
      // Data problem, not a delivery problem. Do NOT block term stamping; still
      // try the in-app bell below so the student is not silent.
      recordError('Student user has no GUC email address', { permanent: true });
    } else {
      const emailResult = await emailService.execute({
        template: 'PROBATION_WARNING',
        email,
        name: fullName,
        extra: { term: term.name, nextTerm, gpa, advisorName, streak },
      });

      if (!emailResult.success) {
        // Retryable: leave the pointer where it was so the next run retries.
        recordError(emailResult.error || 'Email delivery failed');
      } else {
        await Student.updateOne(
          { _id: student._id },
          {
            $set: {
              'probationWarning.email.lastTermOrdinal': termOrdinal,
              'probationWarning.email.lastSentAt': new Date(),
              'probationWarning.email.lastTerm': term._id || null,
              'probationWarning.email.lastTermName': term.name,
              'probationWarning.streakStartOrdinal': streakStartOrdinal,
            },
          }
        );
        result.warningSent = true;
      }
    }
  }

  // ── Notification channel ─────────────────────────────────────────────────
  // Attempted regardless of email outcome so an email outage (or a missing
  // address) cannot suppress the in-app warning.
  if (needsNotification) {
    console.log("[Probation] Sending notification to student: ", fullName);
    try {
      const notification = await notificationService.notifyStudent(
        student,
        templates.probationWarning({
          term: term.name,
          nextTerm,
          gpa,
          advisorName,
          streak,
        })
      );

      if (notification) {
        await Student.updateOne(
          { _id: student._id },
          {
            $set: {
              'probationWarning.notification.lastTermOrdinal': termOrdinal,
              'probationWarning.notification.lastSentAt': new Date(),
            },
          }
        );
        result.notificationCreated = true;
      } else {
        recordError('Notification not created');
      }
    } catch (err) {
      recordError(`Notification failed: ${err.message}`);
    }
  }

  return result;
}

/**
 * Evaluate one term for every ACTIVE advising student.
 *
 * Normal students are excluded on purpose (Req. 118 is an "Advising Student"
 * requirement), as are inactive enrollments.
 */
async function evaluateTerm({ term, dryRun = false }) {
  const termOrdinal = parseTermOrdinal(term.name);
  if (termOrdinal === null) {
    const err = new Error(`Invalid academic term name: ${term?.name}`);
    err.statusCode = 400;
    throw err;
  }

  const students = await Student.find({
    studentType: 'ADVISING',
    enrollmentStatus: 'ACTIVE',
  })
    .populate({ path: 'user', select: 'fullName email' })
    .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } })
    .lean();

  const results = [];
  let warningsDue = 0;
  let warningsSent = 0;
  let notificationsCreated = 0;
  let retryableFailures = 0;
  let permanentFailures = 0;

  for (const student of students) {
    try {
      const result = await evaluateStudent({ student, term, termOrdinal, dryRun });
      results.push(result);
      if (result.warningDue) warningsDue += 1;
      if (result.warningSent) warningsSent += 1;
      if (result.notificationCreated) notificationsCreated += 1;
      if (result.retryableFailure) retryableFailures += 1;
      if (result.permanentFailure) permanentFailures += 1;
    } catch (err) {
      retryableFailures += 1;
      results.push({
        studentId: student.studentId,
        email: student.user?.email || null,
        error: err.message,
        retryableFailure: true,
      });
    }
  }

  // Only stamp the term when no RETRYABLE failure occurred. A permanent problem
  // (e.g. a student with no User.email) must not pin the scheduler on the same
  // term forever. Re-runs keep the original timestamp and never lower the count.
  let evaluatedAt = term.probationEvaluatedAt || null;
  let stamped = false;

  if (!dryRun && retryableFailures === 0) {
    evaluatedAt = term.probationEvaluatedAt || new Date();
    const previousCount = Number(term.probationEvaluatedCount) || 0;

    await AcademicTerm.updateOne(
      { _id: term._id },
      {
        $set: {
          probationEvaluatedAt: evaluatedAt,
          probationEvaluatedCount: Math.max(previousCount, warningsSent),
        },
      }
    );
    stamped = true;
  }

  return {
    term: {
      id: String(term._id),
      name: term.name,
      termEnd: term.termEnd,
      termOrdinal,
    },
    dryRun,
    stamped,
    evaluatedAt,
    evaluated: students.length,
    probationCount: results.filter((r) => r.standing === PROBATION).length,
    warningsDue,
    warningsSent,
    notificationsCreated,
    retryableFailures,
    permanentFailures,
    failures: retryableFailures + permanentFailures,
    students: results,
  };
}

/**
 * Scheduler entry point: evaluate every finished term that has not been
 * stamped yet, oldest first.
 *
 * Stops at the first term that did not stamp. With per-term warnings, a newer
 * term evaluated against an incomplete ledger could compute the wrong streak
 * and skip a warning, so we retry from the earliest un-stamped term on the
 * next tick.
 */
async function runDueEvaluations({ now = new Date() } = {}) {
  console.log(`[probation] Running due evaluations at ${now.toISOString()}`);
  const dueTerms = await AcademicTerm.find({
    termEnd: { $lte: now },
    probationEvaluatedAt: null,
  }).sort({ termEnd: 1 });

  const summaries = [];
  for (const term of dueTerms) {
    try {
      const summary = await evaluateTerm({ term });
      summaries.push(summary);
      if (!summary.stamped && !summary.dryRun) {
        console.warn(
          `[probation] Stopping at ${term.name}: term not stamped ` +
            `(retryable failures: ${summary.retryableFailures}). Will retry next tick.`
        );
        break;
      }
    } catch (err) {
      console.error(`[probation] Evaluation failed for ${term.name}:`, err.message);
      summaries.push({
        term: { id: String(term._id), name: term.name },
        error: err.message,
      });
      break;
    }
  }

  return summaries;
}

/**
 * Start the in-process scheduler. Called once from `server.js` outside tests.
 * Handles are `unref()`ed so they never keep the process alive on their own.
 */
function startScheduler() {
  if (config.NODE_ENV === 'test') return;
  if (intervalHandle) return;

  const run = () =>
    runDueEvaluations().catch((err) => {
      console.error('[probation] Scheduled evaluation failed:', err.message);
    });

  kickoffHandle = setTimeout(run, KICKOFF_DELAY_MS);
  if (typeof kickoffHandle.unref === 'function') kickoffHandle.unref();

  intervalHandle = setInterval(run, CHECK_INTERVAL_MS);
  if (typeof intervalHandle.unref === 'function') intervalHandle.unref();

  console.log(
    `[probation] Scheduler started (every ${CHECK_INTERVAL_MS / 3600000}h, first run in ${
      KICKOFF_DELAY_MS / 1000
    }s).`
  );
}

function stopScheduler() {
  if (kickoffHandle) clearTimeout(kickoffHandle);
  if (intervalHandle) clearInterval(intervalHandle);
  kickoffHandle = null;
  intervalHandle = null;
}

module.exports = {
  parseTermOrdinal,
  termNameFromOrdinal,
  computeProbationStreak,
  upsertHistoryEntry,
  isChannelDue,
  isSameHistoryEntry,
  evaluateStudent,
  evaluateTerm,
  runDueEvaluations,
  startScheduler,
  stopScheduler,
};