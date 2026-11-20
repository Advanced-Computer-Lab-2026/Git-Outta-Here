// Requirements: 16, 17 — academic terms

const express = require('express');
const router = express.Router();
const controller = require('../controllers/termController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/', auth, controller.getAll);
router.get('/active', auth, controller.getActive);
router.get('/:id', auth, controller.getById);
router.post('/', auth, role(['ADMINISTRATOR']), controller.create);
router.put('/:id', auth, role(['ADMINISTRATOR']), controller.update);
router.delete('/:id', auth, role(['ADMINISTRATOR']), controller.remove);

module.exports = router;
