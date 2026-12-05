// Requirements: 131, 133, 135, 138, 139, 140, 141 — timed Summer events

const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const SummerRegistration = require('../models/SummerRegistration');
const rules = require('./summerRules');
const { announceRegistrationOpen } = require('./summerOfferingRules');
const registrationService = require('./summerRegistrationService');
const requestService = require('./summerRequestService');
const notices = require('./summerNotificationService');
const templates = require('./notificationTemplates');

const DAY = 24 * 60 * 60 * 1000;
const INTERVAL_MS = 60 * 1000;

/** Marks a one-time notice as sent. True only for the caller that claimed it. */
async function claim(term, key, now) {
  const result = await AcademicTerm.updateOne(
    { _id: term._id, [`summer.${key}`]: null },
    { $set: { [`summer.${key}`]: now } }
  );
  return result.modifiedCount === 1;
}

// Req. 139, 131-a
async function votingNotices(term, now) {
  const { votingStart, votingEnd } = term.summer;
  const state = rules.votingState(term, now);
  if (state === 'OPEN') {
    if (await CourseOffering.exists({ term: term._id }) && await claim(term, 'votingOpenNotifiedAt', now)) {
      await notices.toAllAdvisingStudents(templates.summerVotingOpened({ term: term.name, deadline: votingEnd }));
    }
    if (votingEnd - votingStart > DAY && votingEnd - now <= DAY && await claim(term, 'votingReminderSentAt', now)) {
      await notices.toAllAdvisingStudents(templates.summerVotingReminder({ term: term.name, deadline: votingEnd }));
    }
  } else if (state === 'CLOSED' && await claim(term, 'votingEndNotifiedAt', now)) {
    await notices.toRole('ADMINISTRATOR', templates.summerVotingEndedAdmin({ term: term.name }));
    await notices.toRole('COORDINATOR', templates.summerVotingEndedCoordinator({ term: term.name }));
  }
}

// Req. 140, 133-a, 138
async function registrationNotices(term, now) {
  const { registrationDeadline } = term.summer;
  const published = await CourseOffering.exists({ term: term._id, publicationStatus: 'published' });
  if (!rules.registrationDeadlinePassed(term, now)) {
    if (!published) return;
    await announceRegistrationOpen(term);
    const openedAt = (await AcademicTerm.findById(term._id).select('summer').lean()).summer.registrationOpenNotifiedAt;
    // A window shorter than a day gets no reminder: the opening notice already gives the deadline.
    if (registrationDeadline - now <= DAY && registrationDeadline - openedAt > DAY
      && await claim(term, 'registrationReminderSentAt', now)) {
      await notices.toAllAdvisingStudents(
        templates.summerRegistrationReminder({ term: term.name, deadline: registrationDeadline })
      );
    }
    return;
  }
  await requestService.expireRequests(term);
  const waiting = await SummerRegistration.find({ term: term._id, status: 'Waitlisted' }).select('_id').lean();
  for (const { _id } of waiting) {
    // eslint-disable-next-line no-await-in-loop
    await registrationService.closeRegistration(_id, {
      from: ['Waitlisted'], status: 'Expired', reason: 'The registration deadline passed.', now,
    });
  }
  if (published && await claim(term, 'registrationEndNotifiedAt', now)) {
    await notices.toRole('COORDINATOR', templates.summerRegistrationEnded({ term: term.name }));
  }
}

// Req. 141 — one warning when a third of the hold time is left.
async function seatWarnings(term, now) {
  const window = (term.summer.seatHoldMinutes * 60000) / 3;
  const due = await SummerRegistration.find({
    term: term._id,
    status: 'Pending_Payment',
    warningSentAt: null,
    paymentDeadline: { $gt: now, $lte: new Date(now.getTime() + window) },
  }).select('_id').lean();
  for (const { _id } of due) {
    // eslint-disable-next-line no-await-in-loop
    const registration = await SummerRegistration.findOneAndUpdate(
      { _id, status: 'Pending_Payment', warningSentAt: null },
      { $set: { warningSentAt: now } },
      { new: true }
    );
    if (!registration) continue;
    // eslint-disable-next-line no-await-in-loop
    await notices.toStudent(registration.student, templates.summerSeatWarning({
      // eslint-disable-next-line no-await-in-loop
      courseCode: await registrationService.courseCodeOf(registration.course),
      deadline: registration.paymentDeadline,
      amount: registration.amount,
    }), { email: true });
  }
}

/** One pass over everything that happens by time. Safe to run repeatedly. */
async function runSummerJobs(now = new Date()) {
  await registrationService.releaseExpiredSeats(now);
  const terms = await AcademicTerm.find({ termType: 'SUMMER', termEnd: { $gte: new Date(now.getTime() - DAY) } });
  for (const term of terms.filter(rules.isConfigured)) {
    if (term.summer.finalizedAt) continue;
    /* eslint-disable no-await-in-loop */
    await votingNotices(term, now);
    await registrationNotices(term, now);
    await seatWarnings(term, now);
    // Waiting students may have become able to take a seat (a clash or limit that no longer applies).
    const waiting = await SummerRegistration.distinct('courseOffering', { term: term._id, status: 'Waitlisted' });
    for (const offeringId of waiting) await registrationService.promoteWaitlist(offeringId, now);
    /* eslint-enable no-await-in-loop */
  }
}

let timer = null;
let kickoff = null;
let running = false;

function startScheduler(intervalMs = INTERVAL_MS) {
  if (timer || process.env.NODE_ENV === 'test') return;
  const run = async () => {
    // A slow pass (many emails) is not overlapped by the next tick.
    if (running) return;
    running = true;
    try {
      await runSummerJobs();
    } catch (err) {
      console.error('[summer] Scheduled run failed:', err.message);
    } finally {
      running = false;
    }
  };
  kickoff = setTimeout(run, 5000);
  timer = setInterval(run, intervalMs);
  kickoff.unref?.();
  timer.unref?.();
}

function stopScheduler() {
  clearTimeout(kickoff);
  clearInterval(timer);
  kickoff = null;
  timer = null;
}

module.exports = { runSummerJobs, startScheduler, stopScheduler };
