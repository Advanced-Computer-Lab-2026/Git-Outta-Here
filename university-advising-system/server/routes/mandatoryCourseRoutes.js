// Requirements: 65–69 — mandatory-course removal requests

const express = require('express');
const router = express.Router();
const controller = require('../controllers/mandatoryCourseController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/requests', auth, role(['COORDINATOR']), controller.listRequests);
router.get('/requests/:id', auth, role(['COORDINATOR']), controller.getRequestById);
router.patch('/requests/:id/respond', auth, role(['COORDINATOR']), controller.respondToRequest);

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.put('/:id/respond', auth, controller.respondToRequest);
router.delete('/:id', auth, controller.remove);

module.exports = router;
