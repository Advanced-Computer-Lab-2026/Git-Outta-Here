// Requirements: 103–107, 110–114 — graduation plans

const express = require('express');
const router = express.Router();
const controller = require('../controllers/graduationController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
// Reqs. 16, 17 — plans can no longer be created or changed after the active term's advising deadline
const { graduationPlanOpen } = require('../middleware/advisingDeadlineMiddleware');

// Advisor endpoints for Graduation Plans (Req 103 - 107)
router.post('/', auth, role(['ADVISOR']), graduationPlanOpen, controller.createDraftPlan);
router.put('/:id', auth, role(['ADVISOR']), graduationPlanOpen, controller.updateDraftPlan);
router.delete('/:id', auth, role(['ADVISOR']), graduationPlanOpen, controller.deleteDraftPlan);
router.post('/:id/submit', auth, role(['ADVISOR']), graduationPlanOpen, controller.submitPlan);

// Req. 113 (+ Req. 117 notification): the Coordinator accepts or rejects a submitted plan with a response note.
router.put('/:id/decision', auth, role(['COORDINATOR']), controller.decidePlan);

// Req. 110 / 111 / 112: view, filter and search graduation plans.
//  /submitted is declared before /:id so it is not read as a plan id.
// Reqs. 103, 133: the offerings the plan builder may use (declared before /:id).
router.get('/plannable-offerings', auth, role(['ADVISOR']), controller.getPlannableOfferings);
// Req. 114: the student's own accepted plan (declared before /:id so it is not read as a plan id).
router.get('/my-plan', auth, role(['STUDENT']), controller.getMyPlan);
router.get('/submitted', auth, role(['ADVISOR', 'COORDINATOR']), controller.getSubmitted);
// A rejection stays visible to the Coordinator as a read-only record of the plan as it was rejected; the plan itself is
// the Advisor's private draft again. Declared before /:id so it is not read as a plan id.
router.get('/rejected', auth, role(['COORDINATOR']), controller.getRejectedRecords);
router.get('/rejected/:id', auth, role(['COORDINATOR']), controller.getRejectedRecord);
router.get('/', auth, role(['ADVISOR', 'COORDINATOR']), controller.getAll);
// Visibility (private drafts, own plans, accepted-only for students) is enforced inside the controller
router.get('/:id', auth, controller.getById);

module.exports = router;