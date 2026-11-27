// Requirements: 5 — in-app notifications

const express = require('express');
const router = express.Router();
const controller = require('../controllers/notificationController');
const auth = require('../middleware/authMiddleware');

// Req 5 — notifications are self-only; no role middleware is required,
// and no :userId path exists. Scoping is done inside the service via req.user.id.

// Literal path before parameterized paths (Express matches top-down).
router.post('/read-all', auth, controller.markAllAsRead);
router.get('/', auth, controller.getMine);
router.patch('/:id/read', auth, controller.markAsRead);

module.exports = router;