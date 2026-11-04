const express = require('express');
const router = express.Router();
const controller = require('../controllers/slotChangeController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req: View / search / filter advising-student slot-change requests.
// Advisors see requests from their assigned advising students; coordinators
// see all advising-student requests (scope is resolved in the controller).
router.get('/advising-requests', auth, role(['ADVISOR', 'COORDINATOR']), controller.listAdvisingRequests);

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;
