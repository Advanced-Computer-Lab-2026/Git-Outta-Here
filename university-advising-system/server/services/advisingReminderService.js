// Requirements: 121 — advising-deadline reminders

/*
 * Req. 121 — advising deadline reminders.
 *
 * Requirement: "As an advisor/coordinator, I should receive reminders before the
 * advising deadline for assigned schedules that remain open. These reminders
 * should be a mail and a notification both."
 *
 * Trigger model: there is no deadline-close UI in this project, so the server
 * triggers the reminder itself. The in-process scheduler looks for academic terms
 * whose advising deadline is still ahead and inside the reminder lead window, then
 * evaluates every active advising student whose assigned schedule remains open.
 *
 * Delivery: one reminder = one email (to the assigned advisor's GUC address) +
 * one in-app notification (bell + Socket.IO), exactly like the Req. 118 probation
 * warning. Each channel advances its own per-term pointer
 * (`advisingReminder.email.lastTerm` / `advisingReminder.notification.lastTerm`)
 * only after that channel succeeded, so a partial failure retries just the failed
 * channel and the same term never re-sends.
 */

const mongoose = require('mongoose');
const AcademicTerm = require('../models/AcademicTerm');
const Student = require('../models/Student');
const User = require('../models/User');
const emailService = require('./emailService');
const notificationService = require('./notificationService');
const notificationTemplates = require('./notificationTemplates');
const { TYPE, EVENT } = require('../utils/notificationEvents');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ADVISING_DEADLINE_REMINDER_LEAD_DAYS = 7; // reminder fires this many days before the advising deadline
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // every 6 hours
const KICKOFF_DELAY_MS = 30 * 1000; // first pass shortly after boot

// Advising workflows that still owe the advisor/coordinator an action before the
// term advising deadline closes the window. A finalized advising schedule ends at
// 'Processed' and is therefore closed — no reminder is due for it.
const OPEN_ADVISING_WORKFLOW_STATUSES = Object.freeze([
  'Draft',
  'Ready for Student Review',
  'Change Request Pending',
  'Pending Approval',
  'Awaiting Payment Choice',
  'Deferred to Next Installment',
  'Ready to Process',
  'Reopened',
]);

let intervalHandle = null;
let kickoffHandle = null;

/**
 * Whole days between `now` and `advisingDeadline` (ceiled, can be fractional-safe).
 */
function daysBetween(now, deadline) {
  const diffMs = new Date(deadline).getTime() - new Date(now).getTime();
  return Math.ceil(diffMs / MS_PER_DAY);
}

/**
 * Req. 121 — true when an assigned advising schedule that is still open deserves
 * a reminder: the term's advising deadline is still in the future and falls within
 * the reminder lead window (the reminder fires *before* the deadline).
 */
function isReminderDue({ advisingDeadline, now = new Date(), leadDays = ADVISING_DEADLINE_REMINDER_LEAD_DAYS } = {}) {
  if (!advisingDeadline) return false;

  const deadline = new Date(advisingDeadline);
  const reference = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(deadline.getTime()) || Number.isNaN(reference.getTime())) return false;
  if (deadline.getTime() <= reference.getTime()) return false;

  const leadMs = Number(leadDays) * MS_PER_DAY;
  return deadline.getTime() - reference.getTime() <= leadMs;
}

/**
 * True when the per-term, per-channel delivery pointer has not fired for the term
 * yet, so this run owns the delivery for that channel.
 */
function isReminderChannelSent(student, channel, termName) {
  const pointer = student?.advisingReminder?.[channel];
  return Boolean(pointer && pointer.lastTerm === termName);
}

/**
 * True when the advising student still owes an advisor/coordinator action (an
 * assigned schedule that has not been finalized). 'Processed' finalizes a
 * advising schedule and closes it.
 */
function isScheduleOpen(student) {
  const workflow = student?.workflowStatus;
  if (!workflow) return false;
  if (OPEN_ADVISING_WORKFLOW_STATUSES.includes(workflow)) return true;
  if (workflow === 'Processed') return false;
  // Any other status (e.g. 'Not Started') means no advising schedule was assigned yet.
  return false;
}

/**
 * Resolve a term by id, by name, or fall back to the currently ACTIVE term.
 */
async function resolveTerm({ termId, termName } = {}) {
  if (termId) {
    if (!mongoose.isValidObjectId(termId)) {
      return { badRequest: 'termId is not a valid id' };
    }
    const term = await AcademicTerm.findById(termId);
    return term ? { term } : { notFound: true };
  }

  if (termName) {
    const exact = String(termName).trim().replace(/\s+/g, '\\s+');
    const term = await AcademicTerm.findOne({
      name: { $regex: `^${exact}$`, $options: 'i' },
    });
    return term ? { term } : { notFound: true };
  }

  // A Summer term has no advising schedules to remind about.
  const term = await AcademicTerm.findOne({ status: 'ACTIVE', termType: { $ne: 'SUMMER' } }).sort({ termStart: -1 });
  return term ? { term } : { notFound: true };
}

/**
 * Req. 121 — evaluate one advising student for one term and deliver the
 * advising-deadline reminder (mail + notification) when the schedule is open and
 * the advising deadline is due.
 *
 * @param {object}  params
 * @param {object}  params.student Lean Student doc (user + advisor populated).
 * @param {object}  params.term     AcademicTerm doc.
 * @param {Date}    params.now      Reference time for the due-check (tests inject).
 * @param {boolean} params.dryRun   Compute only — no email, no bell, no pointer writes.
 */
async function evaluateStudent({ student, term, now = new Date(), dryRun = false } = {}) {
  const user = student?.user && typeof student.user === 'object' ? student.user : null;
  const advisor = student?.advisor && typeof student.advisor === 'object' ? student.advisor : null;
  const advisorUser = advisor?.user && typeof advisor.user === 'object' ? advisor.user : null;

  const studentId = student?.studentId || null;
  const fullName = user?.fullName || 'Advising student';
  const email = user?.email || null;
  const advisorName = advisorUser?.fullName || advisor?.user?.fullName || null;

  const result = {
    studentId,
    fullName,
    email,
    advisor: advisorName,
    term: term?.name || null,
    scheduleOpen: false,
    reminderDue: false,
    reminderSent: false,
    emailSent: false,
    notificationCreated: false,
    error: null,
    retryableFailure: false,
    permanentFailure: false,
  };

  const open = isScheduleOpen(student);
  result.scheduleOpen = open;

  const due = Boolean(open) && isReminderDue({ advisingDeadline: term?.advisingDeadline, now });
  result.reminderDue = due;

  if (dryRun) return result;
  if (!due) return result;

  const termName = term?.name;
  const daysBefore = daysBetween(now, term.advisingDeadline);
  const needsEmail = !isReminderChannelSent(student, 'email', termName);
  const needsNotification = !isReminderChannelSent(student, 'notification', termName);

  const deliver = async () => {
    // ── Email channel ────────────────────────────────────────────────────────
    if (needsEmail) {
      const recipientEmail = advisorUser?.email || advisor?.user?.email || null;
      if (!recipientEmail) {
        // Data problem, not a delivery problem. Do NOT block the notification.
        result.permanentFailure = true;
        result.error = 'Advisor user has no GUC email address';
      } else {
        const emailResult = await emailService.execute({
          template: 'ADVISOR_DEADLINE_REMINDER',
          email: recipientEmail,
          name: advisorName || fullName,
          extra: {
            term: termName,
            studentId,
            advisorName,
            daysBefore,
            advisingDeadline: term?.advisingDeadline,
          },
        });

        if (emailResult.success) {
          result.emailSent = true;
          result.reminderSent = true;
        } else {
          result.retryableFailure = true;
          result.error = emailResult.error || 'Email delivery failed';
        }
      }
    }

    // ── Notification channel ─────────────────────────────────────────────────
    // Attempted independently of the email outcome so an email outage (or a
    // missing advisor address) cannot suppress the in-app reminder.
    if (needsNotification) {
      const payload = notificationTemplates.advisorDeadlineReminder({
        studentId,
        term: termName,
        advisorName,
        daysBefore,
      });

      const created = advisor
        ? await notificationService.notifyAdvisor(advisor, payload)
        : await notificationService.notifyCoordinators(payload);
      const notification = Array.isArray(created) ? created[0] || null : created;

      if (notification) {
        result.notificationCreated = true;
        result.reminderSent = true;
      } else {
        result.retryableFailure = true;
        result.error = 'Notification not created';
      }
    }

    // Advance each channel's pointer only after that channel succeeded, so a
    // partial failure retries just the failed channel on the next run.
    if (result.emailSent) {
      await Student.updateOne(
        { _id: student._id },
        { $set: { 'advisingReminder.email.lastTerm': termName, 'advisingReminder.email.lastSentAt': new Date() } }
      );
    }
    if (result.notificationCreated) {
      await Student.updateOne(
        { _id: student._id },
        { $set: { 'advisingReminder.notification.lastTerm': termName, 'advisingReminder.notification.lastSentAt': new Date() } }
      );
    }
  };

  if (needsEmail || needsNotification) {
    try {
      await deliver();
    } catch (err) {
      result.retryableFailure = true;
      result.error = err.message;
    }
  }

  return result;
}

/**
 * Req. 121 — evaluate one term for every ACTIVE advising student with an
 * assigned schedule that remains open.
 */
async function evaluateTerm({ term, dryRun = false, now = new Date() } = {}) {
  const students = await Student.find({
    studentType: 'ADVISING',
    enrollmentStatus: 'ACTIVE',
  })
    .populate({ path: 'user', select: 'fullName email' })
    .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } })
    .lean();

  const results = [];
  let remindersDue = 0;
  let remindersSent = 0;
  let notificationsCreated = 0;
  let retryableFailures = 0;
  let permanentFailures = 0;

  for (const student of students) {
    try {
      const result = await evaluateStudent({ student, term, now, dryRun });
      results.push(result);
      if (result.reminderDue) remindersDue += 1;
      if (result.emailSent) remindersSent += 1;
      if (result.notificationCreated) notificationsCreated += 1;
      if (result.retryableFailure) retryableFailures += 1;
      if (result.permanentFailure) permanentFailures += 1;
    } catch (err) {
      retryableFailures += 1;
      results.push({
        studentId: student.studentId,
        error: err.message,
        retryableFailure: true,
      });
    }
  }

  return {
    term: {
      id: String(term._id),
      name: term.name,
      advisingDeadline: term.advisingDeadline,
    },
    dryRun,
    evaluated: results.length,
    remindersDue,
    remindersSent,
    notificationsCreated,
    retryableFailures,
    permanentFailures,
    failures: retryableFailures + permanentFailures,
    students: results,
  };
}

/**
 * Req. 121 — scheduler entry point: evaluate every term whose advising deadline
 * is still ahead and inside the reminder lead window, oldest deadline first.
 */
async function runDueReminders({ now = new Date(), dryRun = false } = {}) {
  const leadMs = ADVISING_DEADLINE_REMINDER_LEAD_DAYS * MS_PER_DAY;
  const dueTerms = await AcademicTerm.find({
    advisingDeadline: { $gt: now, $lte: new Date(now.getTime() + leadMs) },
  }).sort({ advisingDeadline: 1 });

  const summaries = [];
  for (const term of dueTerms) {
    try {
      summaries.push(await evaluateTerm({ term, dryRun, now }));
    } catch (err) {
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
  if (process.env.NODE_ENV === 'test') return;
  if (intervalHandle) return;

  const run = () =>
    runDueReminders().catch((err) => {
      console.error('[advisingReminder] Scheduled reminder run failed:', err.message);
    });

  kickoffHandle = setTimeout(run, KICKOFF_DELAY_MS);
  if (typeof kickoffHandle.unref === 'function') kickoffHandle.unref();

  intervalHandle = setInterval(run, CHECK_INTERVAL_MS);
  if (typeof intervalHandle.unref === 'function') intervalHandle.unref();

  console.log(
    `[advisingReminder] Scheduler started (every ${CHECK_INTERVAL_MS / 3600000}h, first run in ${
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
  MS_PER_DAY,
  ADVISING_DEADLINE_REMINDER_LEAD_DAYS,
  OPEN_ADVISING_WORKFLOW_STATUSES,
  daysBetween,
  isReminderDue,
  isReminderChannelSent,
  isScheduleOpen,
  resolveTerm,
  evaluateStudent,
  evaluateTerm,
  runDueReminders,
  startScheduler,
  stopScheduler,
};
