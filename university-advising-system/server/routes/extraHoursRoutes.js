const express = require('express');
const router = express.Router();
const controller = require('../controllers/extraHoursController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// router.get('/', auth, controller.getAll);
// router.get('/:id', auth, controller.getById);
// router.post('/', auth, controller.create);
// router.put('/:id', auth, controller.update);
// router.delete('/:id', auth, controller.remove);

// Req. 83: Request extra credit hours (Advisor only)
router.post('/', auth, role(['ADVISOR']), controller.create);

// Req. 84, 85, 86: View, search, and filter extra-hours requests (Coordinator only)
router.get('/', auth, role(['COORDINATOR']), controller.getAll);

// Req. 88 / Req. 90: Advising Student view their own extra-hours requests
router.get('/my', auth, role(['STUDENT']), controller.getMyRequests);

// Req. 88 & Req. 84 (Single detail view): View specific extra-hours request itemized details
// Accessible by the owning Advising Student, Advisors, or Coordinators
router.get('/:id', auth, role(['STUDENT', 'ADVISOR', 'COORDINATOR']), controller.getById);

// Req. 87: Approve or reject an extra-hours request (Coordinator only)
router.put('/:id', auth, role(['COORDINATOR']), controller.update);

// Req. 90: Choose settlement option (Advising Student)
router.post('/:id/settlement-choice', auth, role(['STUDENT']), controller.chooseSettlement);

// Req. 91: Pay approved extra-hours amount now (Advising Student: Wallet or Sandbox Gateway)
router.post('/:id/pay', auth, role(['STUDENT']), controller.payRequest);

module.exports = router;
