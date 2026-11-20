// Requirements: 118 — probation evaluation

const express = require('express');
const router = express.Router();
const controller = require('../controllers/probationController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req. 118 — end-of-term probation evaluation.
// The in-process scheduler calls the service directly; these routes expose the
// same logic for manual re-runs, demos and tests. Idempotent: a term is only
// emailed once per probation streak.
router.post(
  '/evaluate',
  auth,
  role(['COORDINATOR', 'ADMINISTRATOR']),
  controller.evaluate
);

router.get(
  '/status',
  auth,
  role(['COORDINATOR', 'ADMINISTRATOR']),
  controller.getStatus
);

module.exports = router;
