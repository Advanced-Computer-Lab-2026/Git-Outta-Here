
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/summerController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');

// Req 130 — Administrator launches a voting round
router.post(
  '/voting/launch',
  auth,
  role(['ADMINISTRATOR']),
  ctrl.launchVotingRound
);

// Administrator updates a voting round
router.patch(
  '/voting/rounds/:roundId',
  auth,
  role(['ADMINISTRATOR']),
  ctrl.updateVotingRound
);

// Student voting
router.get(
  '/voting/active',
  auth,
  role(['STUDENT']),
  ctrl.getActiveVotingRound
);

router.post(
  '/voting/:roundId/vote',
  auth,
  role(['STUDENT']),
  ctrl.castVote
);

// Administrator / Coordinator voting-round management
router.get(
  '/voting/rounds',
  auth,
  role(['ADMINISTRATOR', 'COORDINATOR']),
  ctrl.getVotingRounds
);

router.delete(
  '/voting/rounds/:roundId',
  auth,
  role(['ADMINISTRATOR']),
  ctrl.deleteVotingRound
);

// Req 131 — View voting results
router.get(
  '/voting/:roundId/results',
  auth,
  role(['COORDINATOR', 'ADMINISTRATOR']),
  ctrl.getVotingResults
);

// Req 132 — Coordinator creates a summer offering
router.post(
  '/offerings/publish',
  auth,
  role(['COORDINATOR']),
  ctrl.publishOffering
);

// Coordinator edits an existing draft offering
router.patch(
  '/offerings/:offeringId',
  auth,
  role(['COORDINATOR']),
  ctrl.updateSummerOffering
);

// Student sees summer offerings open for registration
router.get(
  '/offerings/published',
  auth,
  role(['STUDENT']),
  ctrl.getPublishedSummerOfferings
);

// Coordinator / Administrator views existing offerings for finalization
router.get(
  '/offerings/term/:term',
  auth,
  role(['COORDINATOR', 'ADMINISTRATOR']),
  ctrl.getSummerOfferingsForCoordinator
);

// Req 133 — Coordinator finalizes offerings
router.post(
  '/finalize',
  auth,
  role(['COORDINATOR']),
  ctrl.finalizeOfferings
);

// Req 135 — Student registers
router.post(
  '/register',
  auth,
  role(['STUDENT']),
  ctrl.registerForSummer
);

// Req 136 — Student pays
router.post(
  '/pay',
  auth,
  role(['STUDENT']),
  ctrl.paySummerTuition
);
router.get(
  '/my-pending-registrations',
  auth,
  role(['STUDENT']),
  ctrl.getMyPendingSummerRegistrations
);

router.get(
  '/my-registrations',
  auth,
  role(['STUDENT']),
  ctrl.getMySummerRegistrations
);
router.post(
  '/offerings/:offeringId/cancel',
  auth,
  role(['COORDINATOR']),
  ctrl.cancelSummerOffering
);
router.post(
    '/offerings/:offeringId/publish',
    auth,
    role(['COORDINATOR']),
    ctrl.publishSummerOffering
);
module.exports = router;
