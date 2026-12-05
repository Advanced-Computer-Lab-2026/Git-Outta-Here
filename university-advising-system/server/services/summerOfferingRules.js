// Requirements: 130, 133 — what a Summer term allows on its course offerings

const AcademicTerm = require('../models/AcademicTerm');
const CourseSlot = require('../models/CourseSlot');
const SummerVote = require('../models/SummerVote');
const SummerRegistration = require('../models/SummerRegistration');
const ServiceError = require('../utils/serviceError');
const { SUMMER_ACTIVE_STATUSES } = require('../constants/statuses');
const rules = require('./summerRules');
const notices = require('./summerNotificationService');
const templates = require('./notificationTemplates');

const idOf = (value) => value?._id || value;

/** The offering's term when it is a configured Summer term, otherwise null. */
async function summerTermOf(offering) {
  const term = await AcademicTerm.findById(idOf(offering.term));
  return rules.isConfigured(term) ? term : null;
}

/** Req. 130 — the offerings of a Summer term are its voting list, which is fixed once voting starts. */
function assertVotingListOpen(term, now = new Date()) {
  if (rules.isConfigured(term) && rules.votingState(term, now) !== 'UPCOMING') {
    throw new ServiceError(
      409,
      `The ${term.name} voting list is locked because voting has started. Courses can no longer be added or removed.`
    );
  }
}

/** An offering students registered for, or wait for, changes only through Summer finalization (Req. 135). */
async function assertNoRegistrations(offeringId, action) {
  const count = await SummerRegistration.countDocuments({ courseOffering: offeringId, status: { $in: SUMMER_ACTIVE_STATUSES } });
  if (count) {
    throw new ServiceError(409, `Cannot ${action}: ${count} student(s) are registered or waiting for this Summer offering.`);
  }
}

/** The number of students the offering's groups can hold: each group holds as many as its smallest slot. */
function capacityOf(slots) {
  const groups = new Map();
  slots.forEach((s) => {
    groups.set(s.groupNumber, Math.min(groups.get(s.groupNumber) ?? Infinity, s.maxCapacity));
  });
  return [...groups.values()].reduce((sum, capacity) => sum + capacity, 0);
}

const votesFor = (termId, courseId) => SummerVote.countDocuments({ term: termId, courses: courseId });

/**
 * Req. 133 — a Summer offering is published after voting, with enough votes and a minimum enrolment its groups can
 * hold. Returns that minimum.
 */
async function assertCanPublishSummer(offering, term, minEnrollment, now = new Date()) {
  if (offering.publicationStatus === 'cancelled') {
    throw new ServiceError(409, 'This offering was cancelled at finalization and cannot be published again.');
  }
  if (rules.votingState(term, now) !== 'CLOSED') {
    throw new ServiceError(409, `Summer offerings can be published after the ${term.name} voting deadline.`);
  }
  if (rules.registrationDeadlinePassed(term, now) || term.summer.finalizedAt) {
    throw new ServiceError(409, `The ${term.name} registration deadline has passed.`);
  }
  const votes = await votesFor(term._id, idOf(offering.course));
  if (votes < term.summer.minVotes) {
    throw new ServiceError(
      409,
      `Ineligible to Offer: this course received ${votes} of the ${term.summer.minVotes} votes it needs.`
    );
  }
  const minimum = Number(minEnrollment ?? offering.minEnrollment);
  if (!Number.isInteger(minimum) || minimum < 1) {
    throw new ServiceError(400, 'A minimum enrolment (a positive whole number) is required to publish a Summer offering.');
  }
  const capacity = capacityOf(await CourseSlot.find({ offering: offering._id }).lean());
  if (minimum > capacity) {
    throw new ServiceError(400, `The minimum enrolment (${minimum}) is above the offering's capacity (${capacity}).`);
  }
  return minimum;
}

/** Req. 146 — announced once, when the first offering of the term is published. */
async function announceRegistrationOpen(term) {
  const claimed = await AcademicTerm.updateOne(
    { _id: term._id, 'summer.registrationOpenNotifiedAt': null },
    { $set: { 'summer.registrationOpenNotifiedAt': new Date() } }
  );
  if (!claimed.modifiedCount) return;
  await notices.toAllAdvisingStudents(
    templates.summerRegistrationOpened({ term: term.name, deadline: term.summer.registrationDeadline })
  );
}

module.exports = {
  summerTermOf,
  assertVotingListOpen,
  assertNoRegistrations,
  capacityOf,
  votesFor,
  assertCanPublishSummer,
  announceRegistrationOpen,
};
