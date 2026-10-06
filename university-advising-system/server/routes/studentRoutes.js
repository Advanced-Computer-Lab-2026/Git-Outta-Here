const express = require('express');
const router = express.Router();
const controller = require('../controllers/studentController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

router.get('/academic-history/:studentIdentifier', auth, role(['ADVISOR', 'COORDINATOR', 'STUDENT']), controller.getStudentAcademicHistory);

router.get('/', auth, controller.getAll);
router.get('/filter', auth,controller.filter);
router.get('/search', auth, controller.search);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);
router.patch('/:id/advisor', auth, role(['COORDINATOR']), controller.assignAdvisor);


module.exports = router;
