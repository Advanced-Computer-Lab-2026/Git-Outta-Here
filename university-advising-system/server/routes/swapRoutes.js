// Requirements: none — placeholder CRUD endpoints

const express = require('express');
const router = express.Router();
const controller = require('../controllers/swapController');
const auth = require('../middleware/authMiddleware');

router.get('/', auth, controller.getAll);

module.exports = router;
