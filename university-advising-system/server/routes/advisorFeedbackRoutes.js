// Requirements: 158-165 — advisor ratings, problem reports, Coordinator meetings and the advisor ratings dashboard

const express = require('express');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/advisorFeedbackController');

const router = express.Router();
const student = role(['STUDENT']);
const coordinator = role(['COORDINATOR']);
const participant = role(['ADVISOR', 'STUDENT']);

// Req. 158, 159 — the advising student's own rating and problem reports
router.get('/mine', auth, student, controller.getMine);
router.post('/ratings', auth, student, controller.submitRating);
router.post('/reports', auth, student, controller.submitReport);

// Req. 160, 162-165 — Coordinator only
router.get('/dashboard', auth, coordinator, controller.getDashboard);
router.get('/reports', auth, coordinator, controller.listReports);
router.patch('/reports/:id/reviewed', auth, coordinator, controller.setReviewed);
router.get('/advisors/:advisorId/history', auth, coordinator, controller.getAdvisorHistory);
router.get('/meetings', auth, coordinator, controller.listMeetings);
router.post('/meetings', auth, coordinator, controller.scheduleMeeting);
router.patch('/meetings/:id/outcome', auth, coordinator, controller.recordOutcome);

// Req. 161 — the advisor or student the meeting is with picks one of the Coordinator's open office hour times
router.get('/meetings/mine', auth, participant, controller.myMeetings);
router.get('/meetings/:id/times', auth, participant, controller.availableTimes);
router.post('/meetings/:id/time', auth, participant, controller.chooseTime);

module.exports = router;
