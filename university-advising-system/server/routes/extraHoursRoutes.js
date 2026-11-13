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

// Req. 84, 85, 86: View, search, and filter extra-hours requests
// Students can view their own requests; Coordinators can view all requests
router.get('/', auth, role(['STUDENT', 'ADVISOR', 'COORDINATOR']), controller.getAll);

// Req. 88 / Req. 90: Advising Student view their own extra-hours requests
router.get('/my', auth, role(['STUDENT']), controller.getMyRequests);

// Financial records (Coordinator / Administrator only)
router.post('/:id/refund', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.refundOrCancel);
router.get('/financials', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getFinancialRecords);

// Req. 96 / Req. 102 / Req. 120: Withdraw a pending request or cancel an approved one.
// Cancelling a settled request leaves it pending coordinator reversal.
router.patch('/:id/cancel', auth, role(['ADVISOR', 'STUDENT', 'COORDINATOR']), controller.cancelRequest);

// Req. 88 & Req. 84 (Single detail view): View specific extra-hours request itemized details
router.get('/:id', auth, role(['STUDENT', 'ADVISOR', 'COORDINATOR']), controller.getById);

// Req. 87: Approve or reject an extra-hours request (Coordinator only)
router.put('/:id', auth, role(['COORDINATOR']), controller.update);

// Req. 90: Choose settlement option (Advising Student)
router.post('/:id/settlement-choice', auth, role(['STUDENT']), controller.chooseSettlement);

// Req. 91: Pay approved extra-hours amount now (Advising Student: Wallet or Sandbox Gateway)
router.post('/:id/pay', auth, role(['STUDENT']), controller.payRequest);

// // Settle payment option for student (Req. 90, 91, 92)
// router.post('/:id/settle', auth, role(['STUDENT']), controller.settlePayment);

module.exports = router;
