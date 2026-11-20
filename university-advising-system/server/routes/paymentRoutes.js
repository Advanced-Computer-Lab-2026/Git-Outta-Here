// Requirements: 94 — payment receipts

const express = require('express');
const router = express.Router();
const controller = require('../controllers/paymentController');
const auth = require('../middleware/authMiddleware');

router.get('/', auth, controller.getAll);
router.get('/:id/pdf', auth, controller.downloadReceiptPDF);
router.get('/:id', auth, controller.getById);

module.exports = router;
