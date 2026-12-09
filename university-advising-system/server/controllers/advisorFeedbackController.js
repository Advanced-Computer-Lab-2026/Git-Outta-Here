// Requirements: 153-160 — advisor feedback, Coordinator meetings and the advisor ratings dashboard

const service = require('../services/advisorFeedbackService');
const { successResponse, errorResponse } = require('../utils/response');

// Wraps a handler so a service error with a statusCode becomes that response, and anything else goes to the
// shared error handler.
const handle = (fn, message = 'Success', statusCode = 200) => async (req, res, next) => {
  try {
    const data = await fn(req);
    return successResponse(res, data, message, statusCode);
  } catch (error) {
    if (error.statusCode) return errorResponse(res, error.message, error.statusCode);
    return next(error);
  }
};

// Advising student (Req. 153, 154)
exports.getMine = handle((req) => service.myFeedback(req.user.id));
exports.submitRating = handle((req) => service.submitRating(req.user.id, req.body), 'Rating submitted', 201);
exports.submitFeedback = handle((req) => service.submitFeedback(req.user.id, req.body), 'Feedback submitted', 201);

// Coordinator (Req. 155, 157-160)
exports.getDashboard = handle((req) => service.dashboard({ termName: req.query.term, advisorId: req.query.advisor }));
exports.listFeedback = handle((req) => service.listFeedback({
  advisorId: req.query.advisor, kind: req.query.kind, reviewed: req.query.reviewed, termName: req.query.term,
}));
exports.setReviewed = handle((req) => service.setFeedbackReviewed(req.params.id, req.body?.reviewed !== false), 'Feedback updated');
exports.setFlagged = handle((req) => service.setFeedbackFlagged(req.params.id, req.body?.flagged !== false), 'Feedback updated');
exports.getAdvisorHistory = handle((req) => service.advisorHistory(req.params.advisorId, new Date(), req.user.id));

exports.scheduleMeeting = handle((req) => service.scheduleMeeting(req.user.id, req.body), 'Meeting scheduled', 201);
exports.listMeetings = handle((req) => service.listMeetings({ advisorId: req.query.advisor, status: req.query.status, coordinatorUserId: req.user.id }));
exports.confirmProposal = handle((req) => service.answerProposal(req.params.id, true), 'Proposed time confirmed');
exports.rejectProposal = handle((req) => service.answerProposal(req.params.id, false), 'Proposed time rejected');
exports.recordOutcome = handle((req) => service.recordOutcome(req.params.id, req.body), 'Outcome recorded');

// Advisor or advising student (Req. 156)
exports.myMeetings = handle((req) => service.myMeetings(req.user.id));
exports.acceptMeeting = handle((req) => service.acceptMeeting(req.user.id, req.params.id), 'Meeting accepted');
exports.proposeTime = handle((req) => service.proposeTime(req.user.id, req.params.id, req.body), 'New time proposed');
