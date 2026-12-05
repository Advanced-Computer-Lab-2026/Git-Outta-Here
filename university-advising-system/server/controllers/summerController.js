// Requirements: 130–138 — Summer voting, registration, payment, requests and finalization

const handle = require('../utils/handle');
const votingService = require('../services/summerVotingService');
const registrationService = require('../services/summerRegistrationService');
const paymentService = require('../services/summerPaymentService');
const requestService = require('../services/summerRequestService');
const finalizationService = require('../services/summerFinalizationService');
const rules = require('../services/summerRules');

// Req. 129, 131 — the Summer term staff are working on
exports.getCurrentTerm = handle(async () => {
  const term = await rules.getCurrentSummerTerm();
  return { data: term ? rules.termSummary(term) : null };
});

// Req. 134
exports.getBallot = handle(async (req) => ({ data: await votingService.ballot(req.user.id) }));

// Req. 134
exports.castVote = handle(async (req) => ({ data: await votingService.castVote(req.user.id, req.body?.courseIds) }));

// Req. 131
exports.getResults = handle(async (req) => ({ data: await votingService.results(req.params.termId) }));

// Req. 135, 137-b
exports.getOverview = handle(async (req) => ({ data: await registrationService.overview(req.user.id) }));

// Req. 135
exports.register = handle(async (req) => ({
  status: 201,
  data: await registrationService.register(req.user.id, req.body || {}),
}));

// Req. 135
exports.withdraw = handle(async (req) => ({ data: await registrationService.withdraw(req.user.id, req.params.registrationId) }));

// Req. 136
exports.getPayments = handle(async (req) => ({ data: await paymentService.pendingPayments(req.user.id) }));

// Req. 136
exports.payWithWallet = handle(async (req) => ({
  data: await paymentService.payWithWallet(req.user.id, req.params.registrationId),
}));

// Req. 136
exports.createCheckout = handle(async (req) => ({
  data: await paymentService.createCheckout(req.user.id, req.params.registrationId),
}));

// Req. 136
exports.confirmCheckout = handle(async (req) => ({
  data: await paymentService.confirmCheckout(req.user.id, req.params.sessionId),
}));

// Req. 138-a
exports.createRequest = handle(async (req) => ({
  status: 201,
  data: await requestService.create(req.user.id, req.body || {}),
}));

// Req. 138-b
exports.advisorDecision = handle(async (req) => ({
  data: await requestService.advisorDecision(req.user, req.params.requestId, req.body || {}),
}));

// Req. 133
exports.finalizeOfferings = handle(async (req) => ({ data: await finalizationService.finalizeOfferings(req.params.termId) }));

// Req. 137-a
exports.getSchedules = handle(async (req) => ({ data: await finalizationService.schedules(req.user) }));

// Req. 137-a
exports.finalizeSchedule = handle(async (req) => ({
  data: await finalizationService.finalizeSchedule(req.user, req.params.studentId),
}));
