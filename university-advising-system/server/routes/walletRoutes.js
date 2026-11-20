// Requirements: 89 — wallet balance and history

const express = require('express');
const router = express.Router();
const controller = require('../controllers/walletController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/', auth, controller.getAll);
// Req. 89: a student sees only their own wallet; finance staff (Coordinator / Administrator) may look up a student's wallet
router.get('/history/:studentId', auth, role(['STUDENT', 'COORDINATOR', 'ADMINISTRATOR']), controller.getWalletHistory);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;
