// Requirements: 153-160 — advisor feedback, Coordinator meetings and the advisor ratings dashboard

const express = require('express');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/advisorFeedbackController');

const router = express.Router();
const student = role(['STUDENT']);
const coordinator = role(['COORDINATOR']);
const participant = role(['ADVISOR', 'STUDENT']);

// Req. 153, 154 — the advising student's own rating and feedback
router.get('/mine', auth, student, controller.getMine);
router.post('/ratings', auth, student, controller.submitRating);
router.post('/feedback', auth, student, controller.submitFeedback);

// Req. 155, 157-160 — Coordinator only
router.get('/dashboard', auth, coordinator, controller.getDashboard);
router.get('/feedback', auth, coordinator, controller.listFeedback);
router.patch('/feedback/:id/reviewed', auth, coordinator, controller.setReviewed);
router.patch('/feedback/:id/flagged', auth, coordinator, controller.setFlagged);
router.get('/advisors/:advisorId/history', auth, coordinator, controller.getAdvisorHistory);
router.get('/meetings', auth, coordinator, controller.listMeetings);
router.post('/meetings', auth, coordinator, controller.scheduleMeeting);
router.patch('/meetings/:id/confirm-proposal', auth, coordinator, controller.confirmProposal);
router.patch('/meetings/:id/reject-proposal', auth, coordinator, controller.rejectProposal);
router.patch('/meetings/:id/outcome', auth, coordinator, controller.recordOutcome);

// Req. 156 — the advisor or student the meeting is with
router.get('/meetings/mine', auth, participant, controller.myMeetings);
router.patch('/meetings/:id/accept', auth, participant, controller.acceptMeeting);
router.patch('/meetings/:id/propose', auth, participant, controller.proposeTime);

module.exports = router;
