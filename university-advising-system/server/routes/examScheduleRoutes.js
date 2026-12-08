// Requirements: 166–183 — exam schedules (midterms and finals): build, publish, vote, decide

const express = require('express');
const router = express.Router();
const controller = require('../controllers/examScheduleController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

const everyone = role(['STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']);
const coordinator = role(['COORDINATOR']);
const staff = role(['COORDINATOR', 'ADMINISTRATOR']);

router.get('/slots', auth, everyone, controller.getSlots);
router.get('/history', auth, staff, controller.history); // not a numbered requirement

router.get('/minimum-days', auth, coordinator, controller.minimumDays); // Req. 167
router.get('/', auth, everyone, controller.list); // Reqs. 175, 176, 177
router.post('/', auth, coordinator, controller.create); // Req. 167
router.get('/:id', auth, everyone, controller.getOne); // Reqs. 175, 176, 177

router.put('/:id/period', auth, coordinator, controller.updatePeriod); // Req. 167
router.put('/:id/placements', auth, coordinator, controller.place); // Reqs. 168, 169, 171
router.post('/:id/suggest', auth, coordinator, controller.suggest); // Req. 170
router.post('/:id/swap', auth, coordinator, controller.swap); // Req. 171
router.delete('/:id/placements/:courseCode', auth, coordinator, controller.clear); // Req. 171

router.post('/:id/publish-draft', auth, coordinator, controller.publishDraft); // Req. 173
router.post('/:id/voting/open', auth, coordinator, controller.openVoting); // Reqs. 173, 179
router.put('/:id/vote', auth, role(['STUDENT']), controller.vote); // Req. 178
router.delete('/:id/vote', auth, role(['STUDENT']), controller.withdrawVote); // Req. 178
router.get('/:id/results', auth, staff, controller.results); // Req. 181
router.put('/:id/decisions/:courseCode', auth, coordinator, controller.decide); // Req. 182
router.post('/:id/publish-final', auth, coordinator, controller.publishFinal); // Reqs. 182, 183

module.exports = router;
