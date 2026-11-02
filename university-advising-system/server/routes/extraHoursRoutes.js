const express = require('express');
const router = express.Router();
const controller = require('../controllers/extraHoursController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// router.get('/', auth, controller.getAll);
// router.get('/:id', auth, controller.getById);
// router.post('/', auth, controller.create);
// router.put('/:id', auth, controller.update);
// router.delete('/:id', auth, controller.remove);

// Req. 83: Request extra credit hours (Advisor only)
router.post('/', auth, role(['ADVISOR']), controller.create);

// Req. 84, 85, 86: View, search, and filter extra-hours requests (Coordinator only)
router.get('/', auth, role(['COORDINATOR']), controller.getAll);
module.exports = router;

// Req. 87: Approve or reject an extra-hours request (Coordinator only)
router.put('/:id', auth, role(['COORDINATOR']), controller.update);
