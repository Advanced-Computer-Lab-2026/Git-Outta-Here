// const express = require('express');
// const router = express.Router();
// const controller = require('../controllers/exitExamController');
// const auth = require('../middleware/authMiddleware');

// router.get('/', auth, controller.getAll);
// router.get('/:id', auth, controller.getById);
// router.post('/', auth, controller.create);
// router.put('/:id', auth, controller.update);
// router.delete('/:id', auth, controller.remove);

// module.exports = router;
const express = require('express');
const router = express.Router();
const controller = require('../controllers/exitExamController');
const auth = require('../middleware/authMiddleware');
const requireRole = require('../middleware/roleMiddleware');

// Advisor request endpoint (Req 108)
router.post('/', auth, requireRole(['ADVISOR']), controller.createExitExamRequest);

// Coordinator review & decision endpoint (Req 109)
router.get('/', auth, requireRole(['ADVISOR', 'COORDINATOR']), controller.getAllExitExamRequests);
router.put('/:id/decision', auth, requireRole(['COORDINATOR']), controller.updateExitExamDecision);

module.exports = router;
