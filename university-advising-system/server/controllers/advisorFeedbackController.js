// Requirements: 158-165 — advisor ratings, problem reports, Coordinator meetings and the advisor ratings dashboard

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

// Advising student (Req. 158, 159)
exports.getMine = handle((req) => service.myFeedback(req.user.id));
exports.submitRating = handle((req) => service.submitRating(req.user.id, req.body), 'Rating submitted', 201);
exports.submitReport = handle((req) => service.submitReport(req.user.id, req.body), 'Report submitted', 201);

// Coordinator (Req. 160, 162-165)
exports.getDashboard = handle((req) => service.dashboard({ termName: req.query.term, advisorId: req.query.advisor }));
exports.listReports = handle((req) => service.listReports({
  advisorId: req.query.advisor, reviewed: req.query.reviewed, termName: req.query.term,
}));
exports.setReviewed = handle((req) => service.setReportReviewed(req.params.id, req.body?.reviewed !== false), 'Report updated');
exports.getAdvisorHistory = handle((req) => service.advisorHistory(req.params.advisorId));

exports.scheduleMeeting = handle((req) => service.scheduleMeeting(req.user.id, req.body), 'Meeting requested', 201);
exports.listMeetings = handle((req) => service.listMeetings({ advisorId: req.query.advisor, status: req.query.status }));
exports.recordOutcome = handle((req) => service.recordOutcome(req.params.id, req.body), 'Outcome recorded');

// Advisor or advising student (Req. 161)
exports.myMeetings = handle((req) => service.myMeetings(req.user.id));
exports.availableTimes = handle((req) => service.availableTimes(req.user.id, req.params.id));
exports.chooseTime = handle((req) => service.chooseTime(req.user.id, req.params.id, req.body), 'Meeting time booked');
