const express = require('express');
const router = express.Router();
const preferenceController = require('../controllers/preferenceController');

// Optional auth middleware imports if needed later:
// const auth = require('../middleware/authMiddleware');
// const role = require('../middleware/roleMiddleware');

// ========================================================
// Req 57 - Advising Student submits/updates scheduling preferences
// POST /api/preferences/submit
// ========================================================
router.post('/submit', preferenceController.submitPreferences);

module.exports = router;
