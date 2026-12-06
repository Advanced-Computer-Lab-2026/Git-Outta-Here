// Requirements: 116, 153 — third-party calendar sync

const express = require('express');
const router = express.Router();
const controller = require('../controllers/calendarController');
const auth = require('../middleware/authMiddleware');
const allow = require('../middleware/roleMiddleware');

// Reqs. 116, 153 - everyone who can have meetings connects their own calendar account.
// Synchronizing and exporting the weekly schedule stays with students (Req. 116).
const connectors = [auth, allow(['STUDENT', 'ADVISOR', 'COORDINATOR'])];
const studentsOnly = [auth, allow(['STUDENT'])];

router.get('/status', ...connectors, controller.getStatus);
router.get('/connect/:provider', ...connectors, controller.getConnectUrl);
router.post('/connect', ...connectors, controller.connect);
router.post('/sync', ...studentsOnly, controller.sync);
router.post('/disconnect', ...connectors, controller.disconnect);
router.get('/export', ...studentsOnly, controller.exportIcs);

module.exports = router;
