// Requirements: 6–9, 14, 53–56 — student list, details and transcripts

const express = require('express');
const router = express.Router();
const controller = require('../controllers/studentController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/academic-history/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR', 'STUDENT']), controller.getStudentAcademicHistory);
// Req 55 - View Transcript
router.get(
  '/transcript/:studentIdentifier/:academicYear',
  auth,
  role(['ADMINISTRATOR', 'ADVISOR', 'COORDINATOR', 'STUDENT']),
  controller.getStudentTranscriptByYear
);

// Req 56 - Download Transcript PDF
router.get(
  '/transcript/:studentIdentifier/:academicYear/pdf',
  auth,
  role(['ADMINISTRATOR', 'ADVISOR', 'COORDINATOR', 'STUDENT']),
  controller.downloadStudentTranscriptPDF
);

router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAll);
router.get('/filter', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.filter);
router.get('/search', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.search);
router.get('/:id', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getById);
router.get('/advising-details/:id', auth, role(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), controller.getAdvisingDetails);
router.post('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.create);
router.put('/:id', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.update);
router.delete('/:id', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.remove);
router.patch('/:id/advisor', auth, role(['COORDINATOR']), controller.assignAdvisor);

module.exports = router;
