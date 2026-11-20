// Requirements: 92, 94, 97, 98 — deferred extra-hours charges

const express = require('express');
const router = express.Router();
const controller = require('../controllers/deferredChargeController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Student routes
router.post('/', auth,  controller.createDeferredCharge);
router.get('/my', auth, role(['STUDENT']), controller.getMyDeferredCharges);
// Req. 94: Download deferred-payment confirmation PDF
router.get('/:id/pdf', auth, controller.downloadConfirmationPDF);

// Coordinator / Admin routes
router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAllDeferredCharges);

module.exports = router;