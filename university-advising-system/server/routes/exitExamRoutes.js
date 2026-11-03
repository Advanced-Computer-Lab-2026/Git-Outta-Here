const express = require('express');
const router = express.Router();
const controller = require('../controllers/exitExamController');
const auth = require('../middleware/authMiddleware');
const requireRole = require('../middleware/roleMiddleware');

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

// Advisor request endpoint (Req 108)
router.post('/', auth, requireRole(['ADVISOR']), controller.createExitExamRequest);

module.exports = router;
