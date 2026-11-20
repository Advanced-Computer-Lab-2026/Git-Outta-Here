// Requirements: 4 — profile view

const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const userProfileService = require('../services/userProfileService');
const { successResponse, errorResponse } = require('../utils/response');

// Req 4 — view own profile.
// Self-only by construction: the profile is derived from req.user.id,
// and there is no :id parameter, so no role check is needed.
router.get('/me', auth, async (req, res, next) => {
  try {
    const profile = await userProfileService.buildProfile(req.user.id);
    if (!profile) {
      return errorResponse(res, 'User not found', 404);
    }
    return successResponse(res, { user: profile }, 'Profile fetched');
  } catch (err) {
    next(err);
  }
});

module.exports = router;