// Requirements: 149–155 — office hours and meetings

const express = require('express');
const protect = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const controller = require('../controllers/meetingController');

const router = express.Router();
const staff = authorizeRoles(['ADVISOR', 'COORDINATOR']);
const booker = authorizeRoles(['STUDENT', 'ADVISOR']);

// Advising students only among students: the services refuse a normal student.
router.use(protect, authorizeRoles(['STUDENT', 'ADVISOR', 'COORDINATOR']));

// Literal paths before /:meetingId (Express matches top-down).
router.get('/calendar.ics', staff, controller.downloadUpcomingCalendarFile);
router.get('/slots/mine', staff, controller.getMySlots);
router.get('/slots/available', booker, controller.getAvailableSlots);
router.post('/slots', staff, controller.publishSlots);
router.patch('/slots/:slotId', staff, controller.updateSlot);
router.delete('/slots/:slotId', staff, controller.withdrawSlot);

router.get('/follow-ups', authorizeRoles(['STUDENT', 'ADVISOR', 'COORDINATOR']), controller.getFollowUps);
router.post('/:meetingId/follow-ups/:followUpId/submit', controller.submitFollowUp);
router.post('/:meetingId/follow-ups/:followUpId/review', controller.reviewFollowUp);
router.get('/reminder-preferences', controller.getReminderPreferences);
router.put('/reminder-preferences', controller.setReminderPreferences);

router.get('/', controller.list);
router.post('/', booker, controller.book);
router.get('/:meetingId', controller.getOne);
router.get('/:meetingId/reschedule-slots', controller.getRescheduleSlots);
router.get('/:meetingId/calendar.ics', controller.downloadCalendarFile);
router.post('/:meetingId/cancel', controller.cancel);
router.post('/:meetingId/change-requests', controller.requestChange);
router.put('/:meetingId/record', staff, controller.record);

module.exports = router;
