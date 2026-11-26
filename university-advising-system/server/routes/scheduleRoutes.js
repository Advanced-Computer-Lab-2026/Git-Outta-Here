// Requirements: 30–42, 121 — student schedules, group assignment, swaps and slot changes

const express = require('express');
const router = express.Router();
const controller = require('../controllers/scheduleController');
const swapController = require('../controllers/swapController'); 
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
// Reqs. 16, 17 — group assignment closes at the term's swap deadline
const { forBodyTerm: swapOpenForTerm } = require('../middleware/swapDeadlineMiddleware');

// Req. 30 — assign group (coordinator only)
router.post('/assign-group', auth, role(['COORDINATOR']), swapOpenForTerm, controller.assignGroup);
// Group templates: the coordinator assigns from them; a student picks preferred groups from them on the
// Scheduling Preferences page (Req. 57). Read only, no student data.
router.get('/available-groups', auth, role(['COORDINATOR', 'STUDENT']), controller.getAvailableGroups);

// Req. 121 — advising deadline reminders (mail + notification) before the advising deadline.
router.post('/reminders/evaluate', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.evaluateAdvisingReminders);

//reqs 38 and 39 
router.get('/swaps/my', auth, role(['STUDENT']), swapController.getMySwapRequests);
router.post('/swaps', auth, role(['STUDENT']), swapController.createSwapRequest);
router.get('/swaps/eligible', auth, role(['STUDENT']), swapController.getEligibleOpenSwaps);
router.patch('/swaps/:id/complete', auth, role(['STUDENT']), swapController.completeSwapRequest);

router.patch('/swaps/:id/withdraw', auth, role(['STUDENT']), swapController.withdrawSwapRequest);   
router.get('/slots/my', auth, role(['STUDENT']), swapController.getMySlotRequests); 
router.post('/slots/request', auth, role(['STUDENT']), swapController.submitSlotChange);
router.patch('/slots/:id/withdraw', auth, role(['STUDENT']), swapController.withdrawSlotRequest);
// Req. 31 — weekly schedule
router.get('/:studentId/weekly', auth, controller.getWeeklySchedule);

// Advising student accepts reviewed schedule -> Ready to Process (Reqs 80, 81)
router.post('/:studentId/accept', auth, role(['STUDENT']), controller.acceptAdvisingSchedule);

// Req. 32 — registered courses
router.get('/:studentId/courses', auth, controller.getRegisteredCourses);

// Req. 33 — course slot details
router.get('/:studentId/courses/:courseCode', auth, controller.getCourseSlots);

// Req. 34 — eligible swap groups
router.get('/:studentId/swap-eligible-groups', auth, controller.getSwapEligibleGroups);


module.exports = router;