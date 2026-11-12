/**
 * Req. 118 — academic probation warnings.
 *
 * Requirement: an advising student receives a warning email after remaining on
 * probation for two consecutive semesters, telling them that failing to leave
 * probation in the following semester may expose them to termination.
 *
 * This service is the only writer of `Student.academicStandingHistory` and
 * `Student.probationWarning`. It deliberately does NOT write
 * `Student.academicStanding`: evaluating a past term must never regress the
 * student's current standing. The standing is an *input* — whatever the
 * registrar/advising process set on the student for that term.
 *
 * Trigger: `runDueEvaluations` is called by the in-process scheduler that
 * `server.js` starts (on boot, then every 6 hours). It evaluates every term
 * whose `termEnd` has passed and which carries no `probationEvaluatedAt`
 * stamp, so a term is processed exactly once. The manual
 * `POST /api/probation/evaluate` endpoint reuses the same code path and is
 * idempotent, which is what the demo and tests drive.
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

function wasAlreadyWarnedForStreak(probationWarning, streakStartOrdinal) {
  if (!probationWarning) return false;
  const warned = probationWarning.streakStartOrdinal;
  if (warned === null || warned === undefined || streakStartOrdinal === null) return false;
  return Number(warned) === Number(streakStartOrdinal);
}

/**
 * True when the stored ledger already says exactly what we would write, so a
 * re-run of the same term does not churn `recordedAt` on every student.
 */
function isSameHistoryEntry(existing, entry) {
  if (!existing) return false;
  return (
    existing.standing === entry.standing &&
    (Number(existing.gpa) || null) === (Number(entry.gpa) || null) &&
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

  const warningDue =
    streak >= 2 && !wasAlreadyWarnedForStreak(student.probationWarning, streakStartOrdinal);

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
  };

  if (dryRun) return result;

  // Record this term's standing (upsert by ordinal) before touching email.
  // Skipped when the row is already identical, so re-runs are side-effect free.
  if (!isSameHistoryEntry(existing, entry)) {
    await Student.updateOne(
      { _id: student._id },
      { $set: { academicStandingHistory: history } }
    );
  }

  if (!warningDue) return result;

  if (!email) {
    result.error = 'Student user has no GUC email address';
    return result;
  }

  const nextTerm = termNameFromOrdinal(termOrdinal + 1);

  const emailResult = await emailService.execute({
    template: 'PROBATION_WARNING',
    email,
    name: fullName,
    extra: { term: term.name, nextTerm, gpa, advisorName },
  });

  if (!emailResult.success) {
    // Do NOT stamp the warning and do NOT create the in-app copy: the next run
    // must retry, and a retry must not produce duplicate notifications.
    result.error = emailResult.error || 'Email delivery failed';
    return result;
  }

  await Student.updateOne(
    { _id: student._id },
    {
      $set: {
        probationWarning: {
          sentAt: new Date(),
          term: term._id || null,
          termName: term.name,
          streakStartOrdinal,
        },
      },
    }
  );

  const notification = await notificationService.notifyStudent(
    student,
    templates.probationWarning({ term: term.name, nextTerm, gpa, advisorName })
  );

  result.warningSent = true;
  result.notificationCreated = Boolean(notification);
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
  let failures = 0;

  for (const student of students) {
    try {
      const result = await evaluateStudent({ student, term, termOrdinal, dryRun });
      results.push(result);
      if (result.warningDue) warningsDue += 1;
      if (result.warningSent) warningsSent += 1;
      if (result.notificationCreated) notificationsCreated += 1;
      if (result.error) failures += 1;
    } catch (err) {
      failures += 1;
      results.push({
        studentId: student.studentId,
        email: student.user?.email || null,
        error: err.message,
      });
    }
  }

  // Only stamp the term when nothing failed. An email outage must leave the
  // term eligible so the scheduler retries it instead of silently dropping it.
  // Re-runs keep the original timestamp and never lower the warning count.
  let evaluatedAt = term.probationEvaluatedAt || null;
  let stamped = false;

  if (!dryRun && failures === 0) {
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
    failures,
    students: results,
  };
}

/**
 * Scheduler entry point: evaluate every finished term that has not been
 * stamped yet. Safe to call repeatedly — the stamp is the idempotency key.
 */
async function runDueEvaluations({ now = new Date() } = {}) {
  const dueTerms = await AcademicTerm.find({
    termEnd: { $lte: now },
    probationEvaluatedAt: null,
  }).sort({ termEnd: 1 });

  const summaries = [];
  for (const term of dueTerms) {
    try {
      summaries.push(await evaluateTerm({ term }));
    } catch (err) {
      console.error(`[probation] Evaluation failed for ${term.name}:`, err.message);
      summaries.push({
        term: { id: String(term._id), name: term.name },
        error: err.message,
      });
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
  wasAlreadyWarnedForStreak,
  isSameHistoryEntry,
  evaluateStudent,
  evaluateTerm,
  runDueEvaluations,
  startScheduler,
  stopScheduler,
};
