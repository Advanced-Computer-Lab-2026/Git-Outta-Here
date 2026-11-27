// Requirements: 83–88, 90–102, 127 — extra credit hours requests and settlements

const express = require('express');
const router = express.Router();
const controller = require('../controllers/extraHoursController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req. 83: Request extra credit hours (Advisor only)
router.post('/', auth, role(['ADVISOR']), controller.create);

// Req. 84, 85, 86: View, search, and filter extra-hours requests
// Students can view their own requests; Coordinators can view all requests
router.get('/', auth, role(['STUDENT', 'ADVISOR', 'COORDINATOR']), controller.getAll);

// Req. 83: how many extra hours may still be requested (declared before /:id)
router.get('/limit', auth, role(['ADVISOR', 'COORDINATOR']), controller.getLimit);

// Req. 88 / Req. 90: Advising Student view their own extra-hours requests
router.get('/my', auth, role(['STUDENT']), controller.getMyRequests);

// Req. 97: Advising Student view extra-hours payment and deferred-charge history
router.get('/my/settlements', auth, role(['STUDENT']), controller.getMySettlementHistory);

// Financial records (Coordinator / Administrator only)
router.post('/:id/refund', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.refundOrCancel);
router.get('/financials', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getFinancialRecords);

// Req. 96 / Req. 102 / Req. 120: Cancel an approved request (Coordinator / Administrator only). The advisor can
// only withdraw a request before the decision (PUT /:id/withdraw). Cancelling a settled request without
// refunding it leaves it pending reversal; POST /:id/refund cancels and reverses it in one step.
router.patch('/:id/cancel', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.cancelRequest);

// Req. 88 & Req. 84 (Single detail view): View specific extra-hours request itemized details
router.get('/:id', auth, role(['STUDENT', 'ADVISOR', 'COORDINATOR']), controller.getById);

// Req. 87: Approve or reject an extra-hours request (Coordinator only)
router.put('/:id', auth, role(['COORDINATOR']), controller.update);

// Req. 90: Choose settlement option (Advising Student)
router.post('/:id/settlement-choice', auth, role(['STUDENT']), controller.chooseSettlement);

// Req. 91: Pay approved extra-hours amount now (Advising Student: Wallet or Sandbox Gateway)
router.post('/:id/pay', auth, role(['STUDENT']), controller.payRequest);

// Req. 91 / 93: Pay through Stripe Checkout (third-party gateway, test mode); retry = create a new session
router.post('/:id/checkout', auth, role(['STUDENT']), controller.createCheckoutSession);
router.get('/checkout/:sessionId/confirm', auth, role(['STUDENT']), controller.confirmCheckoutSession);

// Req. 94: View & download payment receipt or deferred-payment confirmation (Advising Student, Advisor, Coordinator, Admin)
router.get('/:id/document', auth, controller.getSettlementDocument);
router.get('/:id/document/pdf', auth, controller.downloadSettlementDocumentPDF);

// Req. 95: View status and decision history of an extra-hours request (Advising Student, Advisor, Coordinator, Admin)
router.get('/:id/history', auth, controller.getRequestHistory);

// Req. 96: Advisor withdraw extra-hours request before coordinator approval
router.put('/:id/withdraw', auth, role(['ADVISOR']), controller.withdrawRequest);

module.exports = router;
