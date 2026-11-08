const express = require('express');
const router = express.Router();
const controller = require('../controllers/deferredChargeController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Student routes
router.post('/', auth,  controller.createDeferredCharge);
router.get('/my', auth, role(['STUDENT']), controller.getMyDeferredCharges);

// Coordinator / Admin routes
router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAllDeferredCharges);

module.exports = router;