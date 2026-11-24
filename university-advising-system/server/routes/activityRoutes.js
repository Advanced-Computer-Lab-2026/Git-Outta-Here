// Requirements: 123–126 — schedule activity history

const express = require('express');
const router = express.Router();
const controller = require('../controllers/activityController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Requirement 123 — View automatically recorded history of schedule processing and reopening actions
// From the global history page: show all advising students (COORDINATOR, ADMINISTRATOR)
router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAll);

// Req. 123 for the advising student: their own history and its entries (declared before /:activityId).
router.get('/my-history', auth, role(['STUDENT']), controller.getMyHistory);
router.get('/my-history/:activityId', auth, role(['STUDENT']), controller.getMyHistoryEntry);

// From a selected student's advising details: show that student's history (COORDINATOR, ADMINISTRATOR, ADVISOR)
router.get('/student/:studentId', auth, role(['COORDINATOR', 'ADMINISTRATOR', 'ADVISOR']), controller.getByStudentId);
router.get('/:activityId', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getById);

router.post('/', auth, role(['COORDINATOR', 'ADMINISTRATOR', 'ADVISOR']), controller.create);

module.exports = router;
