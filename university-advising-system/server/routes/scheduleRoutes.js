const express = require('express');
const router = express.Router();
const controller = require('../controllers/scheduleController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;


// Req. 30 — assign group (coordinator only)
// Coordinator assigns or reassigns a normal student to a standard schedule group.
router.post('/assign-group', auth, role(['coordinator']), controller.assignGroup);

// Req. 31 — weekly schedule
router.get('/:studentId/weekly', auth, controller.getWeeklySchedule);

// Req. 32 — registered courses
router.get('/:studentId/courses', auth, controller.getRegisteredCourses);

// Req. 33 — course slot details
router.get('/:studentId/courses/:courseCode', auth, controller.getCourseSlots);

// Req. 34 — eligible swap groups
router.get('/:studentId/swap-eligible-groups', auth, controller.getSwapEligibleGroups);

module.exports = router;