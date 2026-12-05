// Requirements: 129–138 — Summer term voting, registration, payment, requests and finalization

const express = require('express');
const protect = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const controller = require('../controllers/summerController');

const router = express.Router();
const student = authorizeRoles(['STUDENT']);
const scheduleStaff = authorizeRoles(['ADVISOR', 'COORDINATOR']);

router.use(protect);

router.get('/terms/current', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR', 'ADVISOR']), controller.getCurrentTerm);
router.get('/terms/:termId/results', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR']), controller.getResults);
router.post('/terms/:termId/finalize', authorizeRoles(['COORDINATOR']), controller.finalizeOfferings);

router.get('/voting', student, controller.getBallot);
router.put('/voting', student, controller.castVote);

router.get('/courses', student, controller.getOverview);
router.post('/registrations', student, controller.register);
router.delete('/registrations/:registrationId', student, controller.withdraw);

router.get('/payments', student, controller.getPayments);
router.post('/registrations/:registrationId/pay', student, controller.payWithWallet);
router.post('/registrations/:registrationId/checkout', student, controller.createCheckout);
router.get('/checkout/:sessionId/confirm', student, controller.confirmCheckout);

router.post('/requests', student, controller.createRequest);
router.put('/requests/:requestId/advisor-decision', authorizeRoles(['ADVISOR']), controller.advisorDecision);

router.get('/schedules', scheduleStaff, controller.getSchedules);
router.post('/schedules/:studentId/finalize', scheduleStaff, controller.finalizeSchedule);

module.exports = router;
