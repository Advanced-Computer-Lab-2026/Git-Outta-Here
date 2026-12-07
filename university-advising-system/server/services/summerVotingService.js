// Requirements: 130, 132, 136 — Summer voting and its results

const mongoose = require('mongoose');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');
const SummerVote = require('../models/SummerVote');
const SummerRegistration = require('../models/SummerRegistration');
const ServiceError = require('../utils/serviceError');
const rules = require('./summerRules');
const { capacityOf } = require('./summerOfferingRules');
const finalizationService = require('./summerFinalizationService');

const courseView = (course) => ({
  id: course._id,
  courseCode: course.courseCode,
  courseName: course.courseName,
  creditHours: course.creditHours,
});

/** Req. 130, 136 — the courses of the voting list the student is allowed to take. */
async function allowedCourses(student, term) {
  const [offerings, transcript] = await Promise.all([
    CourseOffering.find({ term: term._id, publicationStatus: { $ne: 'cancelled' } }).populate('course').lean(),
    rules.transcriptOf(student._id),
  ]);
  return offerings
    .map((o) => o.course)
    .filter((course) => course && !rules.ineligibilityReason(course, student, transcript))
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode));
}

// Req. 136 — the student's own ballot. Other students' votes are never sent.
async function ballot(userId, now = new Date()) {
  const student = await rules.requireAdvisingStudent(userId);
  const term = await rules.getCurrentSummerTerm(now);
  if (!term) return { term: null, courses: [], selected: [] };
   await autoPublishIfVotingEnded(term._id, now);
  const [courses, vote] = await Promise.all([
    allowedCourses(student, term),
    SummerVote.findOne({ term: term._id, student: student._id }).lean(),
  ]);
  const listed = new Set(courses.map((c) => String(c._id)));
  return {
    term: rules.termSummary(term, now),
    courses: courses.map(courseView),
    selected: (vote?.courses || []).map(String).filter((id) => listed.has(id)),
  };
}

// Req. 136 — replaces the student's vote; an empty list withdraws it.
async function castVote(userId, courseIds, now = new Date()) {
  if (!Array.isArray(courseIds) || courseIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    throw new ServiceError(400, 'courseIds must be a list of course ids.');
  }
  const student = await rules.requireAdvisingStudent(userId);
  const term = await rules.getCurrentSummerTerm(now);
  if (!term) throw new ServiceError(404, 'There is no Summer voting at the moment.');
  const state = rules.votingState(term, now);
  if (state === 'UPCOMING') throw new ServiceError(409, `${term.name} voting has not started yet.`);
  if (state === 'CLOSED') throw new ServiceError(409, `${term.name} voting has closed. Votes can no longer be changed.`);

  const chosen = [...new Set(courseIds.map(String))];
  const allowed = new Set((await allowedCourses(student, term)).map((c) => String(c._id)));
  if (chosen.some((id) => !allowed.has(id))) {
    throw new ServiceError(400, 'You can only vote for courses on the voting list that you are allowed to take.');
  }

  if (!chosen.length) {
    await SummerVote.deleteOne({ term: term._id, student: student._id });
  } else {
    await SummerVote.findOneAndUpdate(
      { term: term._id, student: student._id },
      { $set: { courses: chosen } },
      { upsert: true, new: true }
    );
  }
  return { selected: chosen };
}

/**
 * Req. 132 — per offering of a Summer term: total votes (once voting has closed) and enrolment. Only totals are
 * returned, never who voted.
 */
async function results(termId, now = new Date()) {
  const term = await rules.requireSummerTerm(termId);
   await autoPublishIfVotingEnded(term._id, now);
  const offerings = await CourseOffering.find({ term: term._id }).populate('course', 'courseCode courseName creditHours').lean();
  const ids = offerings.map((o) => o._id);
  const closed = rules.votingState(term, now) === 'CLOSED';

  const [slots, votes, registrations] = await Promise.all([
    CourseSlot.find({ offering: { $in: ids } }).lean(),
    closed
      ? SummerVote.aggregate([
        { $match: { term: term._id } },
        { $unwind: '$courses' },
        { $group: { _id: '$courses', total: { $sum: 1 } } },
      ])
      : [],
    SummerRegistration.aggregate([
      { $match: { courseOffering: { $in: ids } } },
      { $group: { _id: { offering: '$courseOffering', status: '$status' }, total: { $sum: 1 } } },
    ]),
  ]);
  const voteMap = new Map(votes.map((v) => [String(v._id), v.total]));
  const countOf = (offeringId, status) => registrations
    .find((r) => String(r._id.offering) === String(offeringId) && r._id.status === status)?.total || 0;

  return {
    term: rules.termSummary(term, now),
    offerings: offerings
      .filter((o) => o.course)
      .map((o) => {
        const total = closed ? voteMap.get(String(o.course._id)) || 0 : null;
        return {
          id: o._id,
          course: courseView(o.course),
          publicationStatus: o.publicationStatus,
          minEnrollment: o.minEnrollment || term.summer.minVotes || 1,
          capacity: capacityOf(slots.filter((s) => String(s.offering) === String(o._id))),
          votes: total,
          eligibleToOffer: closed ? total >= term.summer.minVotes : null,
          paid: countOf(o._id, 'Paid'),
          pending: countOf(o._id, 'Pending_Payment'),
          waitlisted: countOf(o._id, 'Waitlisted'),
          refunded: countOf(o._id, 'Refunded'),
        };
      })
      .sort((a, b) => a.course.courseCode.localeCompare(b.course.courseCode)),
  };
}
/**
 * Run this right after the voting deadline.
 * It checks votes and publishes or cancels drafts.
 */
async function publishQualifiedOfferings(termId) {
  const term = await rules.requireSummerTerm(termId);
  const offerings = await CourseOffering.find({ term: term._id, publicationStatus: 'draft' });

  for (const offering of offerings) {
    // Count how many students voted for this specific course
    const voteCount = await SummerVote.countDocuments({ 
      term: term._id, 
      courses: offering.course._id || offering.course
    });

    // Check against the term's minimum votes
    if (voteCount >= term.summer.minVotes) {
      offering.publicationStatus = 'published';
    } else {
      // offering.publicationStatus = 'cancelled'; // This hides it from registration
       await finalizationService.cancelOffering(offering._id, term, now);
    }
    await offering.save();
  }
}
/**
 * Automatically checks if voting has ended and publishes the courses.
 * Runs silently every time the ballot or results page is loaded.
 */
async function autoPublishIfVotingEnded(termId, now = new Date()) {
  const term = await rules.requireSummerTerm(termId);
  
  // If voting hasn't closed yet, do nothing.
  if (rules.votingState(term, now) !== 'CLOSED') return;

  // Find all draft offerings for this term
  const drafts = await CourseOffering.find({ term: term._id, publicationStatus: 'draft' });
  if (drafts.length === 0) return; // Already published/cancelled

  for (const offering of drafts) {
    const voteCount = await SummerVote.countDocuments({ 
      term: term._id, 
      courses: offering.course 
    });

    if (voteCount >= term.summer.minVotes) {
      offering.publicationStatus = 'published';
    } else {
      offering.publicationStatus = 'cancelled';
    }
    await offering.save();
  }
}
module.exports = { ballot, castVote, results, publishQualifiedOfferings, autoPublishIfVotingEnded };
