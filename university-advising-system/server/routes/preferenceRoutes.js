const express = require('express');
const router = express.Router();
const preferenceController = require('../controllers/preferenceController');
const auth = require('../middleware/authMiddleware');

// ========================================================
// Req 57 - Advising Student submits/updates scheduling preferences
// POST /api/preferences/submit
// ========================================================
router.post('/submit', auth, preferenceController.submitPreferences);
router.get('/my', auth, preferenceController.getMyPreferences);

module.exports = router;
