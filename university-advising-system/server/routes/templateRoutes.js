const express = require('express');
const router = express.Router();
const controller = require('../controllers/templateController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req. 28 — Create for standard schedule template
//fixing the spellings
router.post('/', auth, role(['COORDINATOR']), controller.create);

// Req. 29 — Update
router.put('/:id', auth, role(['COORDINATOR']), controller.update);
router.delete('/:id', auth, role(['COORDINATOR']), controller.deleteTemplate);
// List for frontend
router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAll);
router.get('/:id', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getById);

// Assign students to a template (coordinator)
router.get('/:id/students', auth, role(['COORDINATOR']), controller.getStudents);
router.post('/:id/assign', auth, role(['COORDINATOR']), controller.assignStudents);
router.post('/:id/move', auth, role(['COORDINATOR']), controller.moveStudent);
router.delete('/:id/students/:studentId', auth, role(['COORDINATOR']), controller.removeStudent);
router.delete('/:id', auth, role(['COORDINATOR']), controller.remove);

module.exports = router;    