// const express = require('express');
// const router = express.Router();
// const controller = require('../controllers/graduationController');
// const auth = require('../middleware/authMiddleware');

// router.get('/', auth, controller.getAll);
// router.get('/:id', auth, controller.getById);
// router.post('/', auth, controller.create);
// router.put('/:id', auth, controller.update);
// router.delete('/:id', auth, controller.remove);

// module.exports = router;
const express = require('express');
const router = express.Router();
const controller = require('../controllers/graduationController');
const auth = require('../middleware/authMiddleware');
const requireRole = require('../middleware/roleMiddleware');

// Advisor endpoints for Graduation Plans (Req 103 - 107)
router.post('/', auth, requireRole(['ADVISOR']), controller.createDraftPlan);
router.put('/:id', auth, requireRole(['ADVISOR']), controller.updateDraftPlan);
router.delete('/:id', auth, requireRole(['ADVISOR']), controller.deleteDraftPlan);
router.post('/:id/submit', auth, requireRole(['ADVISOR']), controller.submitPlan);

// General / Read endpoints (Advisor, Coordinator, Student as applicable)
router.get('/', auth, requireRole(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), controller.getAll);
router.get('/:id', auth, controller.getById);

module.exports = router;