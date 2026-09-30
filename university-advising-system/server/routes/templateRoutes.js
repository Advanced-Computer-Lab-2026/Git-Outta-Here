const express = require('express');
const router = express.Router();
const controller = require('../controllers/templateController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req. 28 — Create for standard schedule template
router.post('/', auth, role(['coordinator']), controller.create);

// Req. 29 — Update
router.put('/:id', auth, role(['coordinator']), controller.update);

// List for frontend
router.get('/', auth, role(['coordinator','administrator']), controller.getAll);
router.get('/:id', auth, role(['coordinator','administrator']), controller.getById);
router.delete('/:id', auth, role(['coordinator']), controller.remove);

module.exports = router;    