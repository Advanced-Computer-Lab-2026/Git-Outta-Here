// Requirements: 130–144 — Summer voting, registration, payment, requests and finalization

const handle = require('../utils/handle');
const votingService = require('../services/summerVotingService');
const registrationService = require('../services/summerRegistrationService');
const paymentService = require('../services/summerPaymentService');
const requestService = require('../services/summerRequestService');
const finalizationService = require('../services/summerFinalizationService');
const rules = require('../services/summerRules');

// Req. 129, 132 — the Summer term staff are working on
exports.getCurrentTerm = handle(async () => {
  const term = await rules.getCurrentSummerTerm();
  return { data: term ? rules.termSummary(term) : null };
});

// Req. 136
exports.getBallot = handle(async (req) => ({ data: await votingService.ballot(req.user.id) }));

// Req. 136
exports.castVote = handle(async (req) => ({ data: await votingService.castVote(req.user.id, req.body?.courseIds) }));

// Req. 132
exports.getResults = handle(async (req) => ({ data: await votingService.results(req.params.termId) }));

// Req. 137, 141
exports.getOverview = handle(async (req) => ({ data: await registrationService.overview(req.user.id) }));

// Req. 137, 138
exports.register = handle(async (req) => ({
  status: 201,
  data: await registrationService.register(req.user.id, req.body || {}),
}));

// Req. 137, 138
exports.withdraw = handle(async (req) => ({ data: await registrationService.withdraw(req.user.id, req.params.registrationId) }));

// Req. 139
exports.getPayments = handle(async (req) => ({ data: await paymentService.pendingPayments(req.user.id) }));

// Req. 139
exports.payWithWallet = handle(async (req) => ({
  data: await paymentService.payWithWallet(req.user.id, req.params.registrationId),
}));

// Req. 139
exports.createCheckout = handle(async (req) => ({
  data: await paymentService.createCheckout(req.user.id, req.params.registrationId),
}));

// Req. 139
exports.confirmCheckout = handle(async (req) => ({
  data: await paymentService.confirmCheckout(req.user.id, req.params.sessionId),
}));

// Req. 142
exports.createRequest = handle(async (req) => ({
  status: 201,
  data: await requestService.create(req.user.id, req.body || {}),
}));

// Req. 143
exports.advisorDecision = handle(async (req) => ({
  data: await requestService.advisorDecision(req.user, req.params.requestId, req.body || {}),
}));

// Req. 135
exports.finalizeOfferings = handle(async (req) => ({ data: await finalizationService.finalizeOfferings(req.params.termId) }));

// Req. 140
exports.getSchedules = handle(async (req) => ({ data: await finalizationService.schedules(req.user) }));

// Req. 140
exports.finalizeSchedule = handle(async (req) => ({
  data: await finalizationService.finalizeSchedule(req.user, req.params.studentId),
}));
