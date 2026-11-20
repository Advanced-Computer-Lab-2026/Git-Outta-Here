// Requirements: 116 — third-party calendar sync

const express = require('express');
const router = express.Router();
const controller = require('../controllers/calendarController');
const auth = require('../middleware/authMiddleware');
const allow = require('../middleware/roleMiddleware');

// Req. 116 - third-party calendar synchronization.
// Actors are Normal and Advising students only: a student connects their own
// calendar account and synchronizes their own processed schedule.
const studentsOnly = [auth, allow(['STUDENT'])];

router.get('/status', ...studentsOnly, controller.getStatus);
router.get('/connect/:provider', ...studentsOnly, controller.getConnectUrl);
router.post('/connect', ...studentsOnly, controller.connect);
router.post('/sync', ...studentsOnly, controller.sync);
router.post('/disconnect', ...studentsOnly, controller.disconnect);
router.get('/export', ...studentsOnly, controller.exportIcs);

module.exports = router;
