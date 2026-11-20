// Requirements: 108, 109, 115 — exit-exam requests

const express = require('express');
const router = express.Router();
const controller = require('../controllers/exitExamController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Advisor request endpoint (Req 108)
router.post('/', auth, role(['ADVISOR']), controller.createExitExamRequest);

// Student view of their own requests (Req 115)
router.get('/mine', auth, role(['STUDENT']), controller.getMyExitExamRequests);

// Coordinator review & decision endpoint (Req 109)
router.get('/', auth, role(['ADVISOR', 'COORDINATOR']), controller.getAllExitExamRequests);
router.put('/:id/decision', auth, role(['COORDINATOR']), controller.updateExitExamDecision);

module.exports = router;
