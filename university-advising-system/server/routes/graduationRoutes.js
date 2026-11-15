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

// Req. 110 / 111 / 112: view, filter and search graduation plans.
//  /submitted is declared before /:id so it is not read as a plan id.
router.get('/submitted', auth, role(['ADVISOR', 'COORDINATOR']), controller.getSubmitted);
router.get('/', auth, role(['ADVISOR', 'COORDINATOR']), controller.getAll);
// Visibility (private drafts, own plans, accepted-only for students) is enforced inside the controller
router.get('/:id', auth, controller.getById);

module.exports = router;