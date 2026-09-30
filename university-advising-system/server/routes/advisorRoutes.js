const express = require('express');
const router = express.Router();
const controller = require('../controllers/advisorController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req. 49 — advisor views all advising students
router.get('/advising-students', auth, role(['advisor']), controller.getAdvisingStudents);
//requirement 50 
router.get('/advisingstudents', auth, role(['advisor']), controller.getAllAdvising);

//temp testing without authorization
// router.get('/advisingstudents', controller.getAllAdvising);


router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;
