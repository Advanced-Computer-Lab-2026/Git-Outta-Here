const express = require('express');
const router = express.Router();
const controller = require('../controllers/advisorController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');


//requirement 50 
router.get('/advising-students', auth, role(['ADVISOR']), controller.getAllAdvising);

//requirement 51
router.get('/advising-students/search', auth, role(['ADVISOR']), controller.searchAdvisingStudents);
router.get('/advising-students/filter', auth, role(['ADVISOR']),controller.filterAdvisingStudents);

//temp testing without authorization
// router.get('/advisingstudents', controller.getAllAdvising);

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

router.post('/students/:studentIdentifier/create-draft-schedule', auth, role(['ADVISOR', 'COORDINATOR']), controller.createDraftSchedule);
router.post('/students/:studentIdentifier/add-mandatory-courses', auth, role(['ADVISOR', 'COORDINATOR']), controller.addMandatoryCourses);
router.post('/students/:studentIdentifier/add-bachelor-project', auth, role(['ADVISOR', 'COORDINATOR']), controller.addBachelorProject);
router.post('/students/:studentIdentifier/request-mandatory-course-removal', auth, role(['ADVISOR']), controller.requestMandatoryCourseRemoval);

// Requirement 71 — Add an eligible non-mandatory course to an advising student's draft schedule
// Needed to attach elective or non-mandatory courses to a draft schedule with prerequisite and credit ceiling validation
router.post('/students/:studentIdentifier/draft/courses', auth, role(['ADVISOR', 'COORDINATOR']), controller.addNonMandatoryCourse);
router.post('/students/:studentIdentifier/draft-courses', auth, role(['ADVISOR', 'COORDINATOR']), controller.addNonMandatoryCourse);

// Requirement 72 — Remove a non-mandatory course from an advising student's draft schedule
// Needed to remove elective courses and automatically release any associated slot capacities
router.delete('/students/:studentIdentifier/draft/courses/:courseIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), controller.removeNonMandatoryCourse);
router.delete('/students/:studentIdentifier/draft-courses/:courseIdentifier', auth, role(['ADVISOR', 'COORDINATOR']), controller.removeNonMandatoryCourse);

// Requirement 74 — Save an advising student's incomplete schedule as a draft and continue editing it later
// Needed to inspect current partial draft state and persist work without forcing full schedule validation
router.get('/students/:studentIdentifier/draft', auth, role(['ADVISOR', 'COORDINATOR']), controller.getDraftSchedule);
router.post('/students/:studentIdentifier/draft/save', auth, role(['ADVISOR', 'COORDINATOR']), controller.saveDraftSchedule);
router.put('/students/:studentIdentifier/draft', auth, role(['ADVISOR', 'COORDINATOR']), controller.saveDraftSchedule);

router.get('/lookup', auth, controller.lookup);
router.get('/registered-staff', auth, role(['COORDINATOR']), controller.getUnlinkedRegisteredStaff);
router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;
