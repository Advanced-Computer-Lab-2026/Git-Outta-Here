// Requirements: 65–69 — mandatory-course removal requests

const express = require('express');
const router = express.Router();
const controller = require('../controllers/mandatoryCourseController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/requests', auth, role(['COORDINATOR']), controller.listRequests);
router.get('/requests/:id', auth, role(['COORDINATOR']), controller.getRequestById);
router.patch('/requests/:id/respond', auth, role(['COORDINATOR']), controller.respondToRequest);

router.put('/:id/respond', auth, controller.respondToRequest);

module.exports = router;
