const express = require('express');
const router = express.Router();
const controller = require('../controllers/advisorSummerController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
//advisorSummerRoutes

//Req 137
// Selection table: my advising students + their paid-Summer counts.
router.get(
  '/students',
  auth,
  role(['ADVISOR']),
  controller.listMyStudents
);
// One student's paid Summer registrations.
router.get(
  '/student/:studentId/summer-registrations',
  auth,
  role(['ADVISOR']),
  controller.getStudentSummerRegistrations
);
// Generate official Summer ProcessedSchedule
router.post(
  '/student/:studentId/generate-schedule',
  auth,
  role(['ADVISOR']),
  controller.generateSummerSchedule
);

module.exports = router;