// Requirements: 28, 29, 30 — standard schedule templates

const express = require('express');
const router = express.Router();
const controller = require('../controllers/templateController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
// Reqs. 16, 17 — group assignment closes at the template term's swap deadline
const { forTemplate: swapOpen } = require('../middleware/swapDeadlineMiddleware');

// Req. 28 — Create for standard schedule template
//fixing the spellings
router.post('/', auth, role(['COORDINATOR']), controller.create);

// Req. 29 — Update
router.put('/:id', auth, role(['COORDINATOR']), controller.update);
// List for frontend
router.get('/', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getAll);
router.get('/:id', auth, role(['COORDINATOR', 'ADMINISTRATOR']), controller.getById);

// Assign students to a template (coordinator)
router.get('/:id/students', auth, role(['COORDINATOR']), controller.getStudents);
router.post('/:id/assign', auth, role(['COORDINATOR']), swapOpen, controller.assignStudents);
router.post('/:id/unassign', auth, role(['COORDINATOR']), swapOpen, controller.unassignStudents);
router.post('/:id/move', auth, role(['COORDINATOR']), swapOpen, controller.moveStudent);
router.delete('/:id/students/:studentId', auth, role(['COORDINATOR']), swapOpen, controller.removeStudent);

module.exports = router;    