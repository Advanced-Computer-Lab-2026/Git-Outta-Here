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

router.post('/students/:studentIdentifier/create-draft-schedule', auth, role(['ADVISOR', 'COORDINATOR']), controller.createDraftSchedule);
router.post('/students/:studentIdentifier/add-mandatory-courses', auth, role(['ADVISOR', 'COORDINATOR']), controller.addMandatoryCourses);
router.post('/students/:studentIdentifier/add-bachelor-project', auth, role(['ADVISOR', 'COORDINATOR']), controller.addBachelorProject);
router.post('/students/:studentIdentifier/request-mandatory-course-removal', auth, role(['ADVISOR']), controller.requestMandatoryCourseRemoval);

router.get('/lookup', auth, controller.lookup);
router.get('/registered-staff', auth, role(['COORDINATOR']), controller.getUnlinkedRegisteredStaff);
router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;
