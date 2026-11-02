const express = require('express');
const router = express.Router();
const controller = require('../controllers/activityController');
const auth = require('../middleware/authMiddleware');

router.get('/', auth, controller.getAll);
router.get('/student/:studentId', auth, controller.getByStudentId);
router.post('/', auth, controller.create);

module.exports = router;
