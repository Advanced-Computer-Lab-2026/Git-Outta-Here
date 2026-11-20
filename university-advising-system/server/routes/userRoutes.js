// Requirements: 10 — activate/deactivate user accounts

const express = require('express');
const router = express.Router();
const controller = require('../controllers/userController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/', auth, role(['ADMINISTRATOR']), controller.getAll);

router.put('/status', auth, role(['ADMINISTRATOR']), controller.updateStatus);

module.exports = router;
