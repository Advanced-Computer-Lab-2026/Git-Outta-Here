const express = require('express');
const router = express.Router();
const controller = require('../controllers/mandatoryCourseController');
const auth = require('../middleware/authMiddleware');

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.put('/:id/respond', auth, controller.respondToRequest);
router.delete('/:id', auth, controller.remove);

module.exports = router;
