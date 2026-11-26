// Requirements: 16, 17, 62-82, 103-107 — advising work closes at the term's advising deadline

const advisingService = require('../services/advisingService');

/** True when the term's advising deadline has passed at `now`. A term without a deadline never closes. */
function isPastAdvisingDeadline(term, now = new Date()) {
  if (!term || !term.advisingDeadline) return false;
  return new Date(term.advisingDeadline).getTime() <= new Date(now).getTime();
}

/**
 * A middleware that answers 400 once the advising deadline has passed. The term is the one the request names
 * (body or query `term`, as the schedule builder sends it), otherwise the active term, as the builder's own lookups
 * do. An unknown term is left to the controller, which answers it. `closedMessage(term)` is the refusal text.
 */
function advisingOpen(closedMessage) {
  return async (req, res, next) => {
    try {
      const termIdentifier = req.body?.term || req.body?.academicTerm || req.query?.term;
      const term = await advisingService.resolveAcademicTerm(termIdentifier);
      if (isPastAdvisingDeadline(term)) {
        return res.status(400).json({ success: false, message: closedMessage(term), errors: null });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

// Every change to an advising schedule (draft, courses, slots, removal requests, send for review, process, reopen).
module.exports = advisingOpen(
  (term) => `The advising deadline for ${term.name} has passed. Advising schedules can no longer be changed.`
);

// Graduation plans (Req. 103-107): creating, editing, deleting a draft and submitting it. A plan spans several
// future terms, so the deadline is the active term's.
module.exports.graduationPlanOpen = advisingOpen(
  (term) => `The advising deadline for ${term.name} has passed. Graduation plans can no longer be created or changed.`
);

// Exit exam requests (Req. 108): taken as part of graduation planning, so they close with the plans.
module.exports.exitExamRequestOpen = advisingOpen(
  (term) => `The advising deadline for ${term.name} has passed. New exit exam requests can no longer be created.`
);

module.exports.isPastAdvisingDeadline = isPastAdvisingDeadline;
