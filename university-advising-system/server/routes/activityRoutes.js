// Requirements: 123–126 — schedule activity history

const express = require('express');
const router = express.Router();
const controller = require('../controllers/activityController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Requirement 123 — View automatically recorded history of schedule processing and reopening actions
// From the global history page: show all advising students (COORDINATOR, ADMINISTRATOR)
router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAll);

// From a selected student's advising details: show that student's history (COORDINATOR, ADMINISTRATOR).
// The history of processing and reopening is not available to students or advisors.
router.get('/student/:studentId', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getByStudentId);
router.get('/:activityId', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getById);

router.post('/', auth, role(['COORDINATOR', 'ADMINISTRATOR', 'ADVISOR']), controller.create);

module.exports = router;
