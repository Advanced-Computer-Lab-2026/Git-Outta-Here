// Requirements: 89 — wallet balance and history

const express = require('express');
const router = express.Router();
const controller = require('../controllers/walletController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req. 89: a student sees only their own wallet; finance staff (Coordinator / Administrator) may look up a student's wallet
router.get('/history/:studentId', auth, role(['STUDENT', 'COORDINATOR', 'ADMINISTRATOR']), controller.getWalletHistory);

module.exports = router;
