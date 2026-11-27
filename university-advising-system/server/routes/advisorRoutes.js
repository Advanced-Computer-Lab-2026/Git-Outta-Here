// Requirements: 11, 12, 50–64, 70–82 — advisor management and advising schedules

const express = require('express');
const router = express.Router();
const controller = require('../controllers/advisorController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const assigned = require('../middleware/assignedAdvisorMiddleware');
// Reqs. 16, 17 — every change to an advising schedule stops at the term's advising deadline
const advisingOpen = require('../middleware/advisingDeadlineMiddleware');

//requirement 50 
router.get('/advising-students', auth, role(['ADVISOR']), controller.getAllAdvising);

//requirement 51
router.get('/advising-students/search', auth, role(['ADVISOR']), controller.searchAdvisingStudents);
router.get('/advising-students/filter', auth, role(['ADVISOR']),controller.filterAdvisingStudents);

//temp testing without authorization

// Req 53 — View specific student's advising details
router.get('/advising-students/:id', auth, role(['ADVISOR']), controller.getAdvisingStudentDetails);

router.get('/academic-history/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR', 'STUDENT']), controller.getStudentAcademicHistory);
router.get('/transcript/:studentIdentifier/:academicYear', auth, role(['ADVISOR', 'COORDINATOR', 'STUDENT']), controller.getStudentTranscriptByYear);
router.get('/transcript/:studentIdentifier/:academicYear/pdf', auth, role(['ADVISOR', 'COORDINATOR', 'STUDENT']), controller.downloadStudentTranscriptPDF);
router.get('/scheduling-preferences/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), controller.getStudentSchedulingPreferences);
router.get('/mandatory-candidates/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), controller.getMandatoryCourseCandidates);
// Requirement 70 — View other courses an advising student is eligible to take in the selected term
// Needed for advisors and coordinators to browse and pick non-mandatory courses during draft schedule creation
router.get('/eligible-courses/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), controller.getEligibleOtherCourses);
router.get('/students/:studentIdentifier/eligible-courses', auth, role(['ADVISOR', 'COORDINATOR']), controller.getEligibleOtherCourses);

// Requirement 73 — View selected, allowed, extra and remaining credit hours while building an advising student's schedule
// Needed to provide live validation of credit-hour ceilings (base allowance + approved extra hours - draft selected hours)
router.get('/credit-hours/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), controller.getCreditHoursSummary);
router.get('/students/:studentIdentifier/credit-hours', auth, role(['ADVISOR', 'COORDINATOR']), controller.getCreditHoursSummary);

router.post('/students/:studentIdentifier/create-draft-schedule', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, controller.createDraftSchedule);
router.post('/students/:studentIdentifier/add-mandatory-courses', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, controller.addMandatoryCourses);
router.post('/students/:studentIdentifier/add-bachelor-project', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, controller.addBachelorProject);
router.post('/students/:studentIdentifier/request-mandatory-course-removal', auth, role(['ADVISOR']), advisingOpen, controller.requestMandatoryCourseRemoval);
// Req. 69 — Coordinator removes a mandatory course directly; Reqs. 63, 69 — put a removed course back
router.post('/students/:studentIdentifier/remove-mandatory-course', auth, role(['COORDINATOR']), advisingOpen, controller.removeMandatoryCourseDirectly);
router.post('/students/:studentIdentifier/restore-mandatory-course', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.restoreMandatoryCourse);
// Reqs. 59, 60 — Bachelor-project eligibility with reasons, and the draft's bachelor decision
router.get('/students/:studentIdentifier/bachelor-eligibility', auth, role(['ADVISOR', 'COORDINATOR']), controller.getBachelorEligibility);
router.put('/students/:studentIdentifier/draft/bachelor-decision', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.saveBachelorDecision);

// Requirement 71 — Add an eligible non-mandatory course to an advising student's draft schedule
// Needed to attach elective or non-mandatory courses to a draft schedule with prerequisite and credit ceiling validation
router.post('/students/:studentIdentifier/draft/courses', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.addNonMandatoryCourse);
router.post('/students/:studentIdentifier/draft-courses', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.addNonMandatoryCourse);

// Requirement 72 — Remove a non-mandatory course from an advising student's draft schedule
// Needed to remove elective courses and automatically release any associated slot capacities
router.delete('/students/:studentIdentifier/draft/courses/:courseIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.removeNonMandatoryCourse);
router.delete('/students/:studentIdentifier/draft-courses/:courseIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.removeNonMandatoryCourse);

// Requirement 74 — Save an advising student's incomplete schedule as a draft and continue editing it later
// Needed to inspect current partial draft state and persist work without forcing full schedule validation
router.get('/students/:studentIdentifier/draft', auth, role(['ADVISOR', 'COORDINATOR']), controller.getDraftSchedule);
router.post('/students/:studentIdentifier/draft/save', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.saveDraftSchedule);
router.put('/students/:studentIdentifier/draft', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.saveDraftSchedule);

// Requirement 75 — Select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities
// Needed for advisors and coordinators to view categorized available slots (lecture/tutorial/lab) with real-time seat capacities
router.get('/students/:studentIdentifier/draft/courses/:courseIdentifier/available-slots', auth, role(['ADVISOR', 'COORDINATOR']), controller.getCourseSlotsWithCapacity);
router.get('/courses/:courseIdentifier/available-slots', auth, role(['ADVISOR', 'COORDINATOR']), controller.getCourseSlotsWithCapacity);
router.get('/courses/:courseIdentifier/slots', auth, role(['ADVISOR', 'COORDINATOR']), controller.getCourseSlotsWithCapacity);

// Requirement 76 — Assign a student's lecture, tutorial and lab slots for a selected course
// Needed to assign slots to a student's draft schedule while atomically locking capacity and preventing timetable collisions
router.post('/students/:studentIdentifier/draft/courses/:courseIdentifier/slots', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.assignCourseSlots);
router.post('/students/:studentIdentifier/draft/slots', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.assignCourseSlots);

// Requirement 77 — Change a student's assigned lecture, tutorial or lab slot
// Needed to change an assigned slot to another group of matching component type, atomically transferring capacity and checking overlaps
router.put('/students/:studentIdentifier/draft/slots', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.changeAssignedSlot);

// Requirement 78 — Remove a student's assigned lecture, tutorial or lab slot
// Needed to remove an assigned slot from a draft schedule and atomically release its seat capacity back to the offering
router.delete('/students/:studentIdentifier/draft/slots/:slotId', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.removeAssignedSlot);
// Clear all slots of the draft at once (Slots page, trash icon of the Schedule card)
router.delete('/students/:studentIdentifier/draft/all-slots', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.clearAssignedSlots);
router.delete('/students/:studentIdentifier/draft/slots', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.removeAssignedSlot);

// Requirement 79 — View all validation issues in a draft schedule before processing
// Needed to run comprehensive integrity audit (prerequisites, missing mandatory, missing slots, capacity, clashes, hours)
router.get('/students/:studentIdentifier/draft/validate', auth, role(['ADVISOR', 'COORDINATOR']), controller.validateDraftSchedule);

// Requirement 80 — Mark a completed and valid advising schedule as Ready for Student Review
// Needed to validate schedule completeness and unlock student review and pre-processing slot-change requests
router.post('/students/:studentIdentifier/draft/ready-for-review', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.markScheduleReadyForReview);
router.post('/students/:studentIdentifier/draft/mark-ready', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.markScheduleReadyForReview);

// Requirement 81 — Process a valid advising schedule
// Needed to authoritatively finalize schedule, lock registration, clear blocking steps, and log audit activity
router.post('/students/:studentIdentifier/draft/process', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.processAdvisingSchedule);

// Requirement 82 — Reopen a processed advising schedule and provide a reason
// Needed to reopen finalized or reviewed schedule with mandatory justification, bumping version and hiding from student
router.post('/students/:studentIdentifier/draft/reopen', auth, role(['ADVISOR', 'COORDINATOR']), advisingOpen, assigned, controller.reopenAdvisingSchedule);

// Requirement 123 — View schedule processing and reopening history for a selected student
// The Coordinator views that student's schedule audit history from the student advising details (not Advisors or Students)
router.get('/students/:studentIdentifier/activity', auth, role(['COORDINATOR']), (req, res, next) => {
  req.params.studentId = req.params.studentIdentifier;
  return require('../controllers/activityController').getByStudentId(req, res, next);
});
router.get('/students/:studentIdentifier/history', auth, role(['COORDINATOR']), (req, res, next) => {
  req.params.studentId = req.params.studentIdentifier;
  return require('../controllers/activityController').getByStudentId(req, res, next);
});
// Requirement: Get students assigned specifically to the logged-in advisor user
router.get('/advisor-students', auth, role(['ADVISOR', 'COORDINATOR']), controller.getAdvisorStudents);
router.get('/advisees', auth, role(['ADVISOR', 'COORDINATOR']), controller.getAdvisorStudents);

router.get('/lookup', auth, role(['COORDINATOR']), controller.lookup);
router.get('/registered-staff', auth, role(['COORDINATOR']), controller.getUnlinkedRegisteredStaff);
router.get('/', auth, controller.getAll);
router.get('/students/:studentIdentifier/profile', auth, role(['ADVISOR']), require('../controllers/studentController').getAdvisingStudentProfile);
router.get('/:id', auth, controller.getById);
router.post('/', auth, role(['COORDINATOR']), controller.create);
router.put('/:id', auth, role(['COORDINATOR']), controller.update);
router.delete('/:id', auth, role(['COORDINATOR']), controller.remove);

module.exports = router;
