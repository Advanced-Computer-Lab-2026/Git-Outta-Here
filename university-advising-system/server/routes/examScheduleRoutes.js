// Requirements: 156–176 — exam schedules (midterms and finals): build, publish, vote, decide

const express = require('express');
const router = express.Router();
const controller = require('../controllers/examScheduleController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

const everyone = role(['STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']);
const coordinator = role(['COORDINATOR']);
const staff = role(['COORDINATOR', 'ADMINISTRATOR']);

router.get('/slots', auth, everyone, controller.getSlots);
router.get('/history', auth, staff, controller.history); // Reqs. 165, 166

router.get('/', auth, everyone, controller.list); // Reqs. 162, 163, 164
router.post('/', auth, coordinator, controller.create); // Req. 156
router.get('/:id', auth, everyone, controller.getOne); // Reqs. 162, 163, 164

router.put('/:id/placements', auth, coordinator, controller.place); // Reqs. 157, 158, 159
router.post('/:id/suggest', auth, coordinator, controller.suggest); // Reqs. 157, 158
router.post('/:id/swap', auth, coordinator, controller.swap); // Req. 159
router.delete('/:id/placements/:courseCode', auth, coordinator, controller.clear); // Req. 159

router.post('/:id/publish-draft', auth, coordinator, controller.publishDraft); // Req. 161
router.post('/:id/voting/open', auth, coordinator, controller.openVoting); // Reqs. 167, 171
router.post('/:id/voting/close', auth, coordinator, controller.closeVoting); // Reqs. 170, 172
router.put('/:id/vote', auth, role(['STUDENT']), controller.vote); // Req. 168
router.delete('/:id/vote', auth, role(['STUDENT']), controller.withdrawVote); // Req. 168
router.get('/:id/results', auth, staff, controller.results); // Req. 173
router.put('/:id/decisions/:courseCode', auth, coordinator, controller.decide); // Req. 174
router.post('/:id/publish-final', auth, coordinator, controller.publishFinal); // Reqs. 175, 176

module.exports = router;
