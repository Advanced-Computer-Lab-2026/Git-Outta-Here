const express = require('express');
const router = express.Router();
const controller = require('../controllers/authController');
const auth = require('../middleware/authMiddleware');
const validate = require('../middleware/validationMiddleware');
const { loginSchema } = require('../validators/authValidators');

// Req 1.0 — Log in with GUC email + password (no auth required).
router.post('/login', validate(loginSchema), controller.login);

// Salma - Account activation for new advisors
router.post('/setup-password', controller.setupPassword);

// Existing generic CRUD routes (kept as-is).
router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;