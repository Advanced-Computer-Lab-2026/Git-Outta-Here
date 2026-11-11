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
const role = require('../middleware/roleMiddleware');
// const requireRole = require('../middleware/roleMiddleware');

// Advisor endpoints for Graduation Plans (Req 103 - 107)
router.post('/', auth, role(['ADVISOR']), controller.createDraftPlan);
router.put('/:id', auth, role(['ADVISOR']), controller.updateDraftPlan);
router.delete('/:id', auth, role(['ADVISOR']), controller.deleteDraftPlan);
router.post('/:id/submit', auth, role(['ADVISOR']), controller.submitPlan);

// Req. 117 — route + notification declared; decision logic is a handoff (501).
router.put('/:id/decision', auth, role(['COORDINATOR']), controller.decidePlan);

// General / Read endpoints (Advisor, Coordinator, Student as applicable)
router.get('/', auth, role(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), controller.getAll);
router.get('/:id', auth, controller.getById);

module.exports = router;