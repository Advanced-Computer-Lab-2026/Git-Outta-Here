// Requirements: 43–48 — advising slot-change requests

const express = require('express');
const router = express.Router();
const controller = require('../controllers/slotChangeController');
const service = require('../services/slotChangeService');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const { successResponse, errorResponse } = require('../utils/response');

// Req: View / search / filter advising-student slot-change requests.
// Advisors see requests from their assigned advising students; coordinators
// see all advising-student requests (scope is resolved in the controller).
router.get('/advising-requests', auth, role(['ADVISOR', 'COORDINATOR']), controller.listAdvisingRequests);

// Req: view one request's details + current slot vs alternatives (capacity/clash).
router.get('/advising-requests/:id', auth, role(['ADVISOR', 'COORDINATOR']), async (req, res, next) => {
  try {
    const result = await service.getRequestDetails(req.params.id, req.user);
    return successResponse(res, result, 'Slot change request details fetched');
  } catch (error) {
    if (error.statusCode) return errorResponse(res, error.message, error.statusCode);
    next(error);
  }
});

// Req: approve or reject with an optional response note; approval selects the
// exact replacement slot (atomic capacity + clash validation inside the service).
router.post('/advising-requests/:id/decision', auth, role(['ADVISOR', 'COORDINATOR']), async (req, res, next) => {
  try {
    const { decision, responseNote, replacementSlotId } = req.body;
    const result = await service.decideRequest(req.params.id, decision, responseNote, replacementSlotId, req.user);
    return successResponse(res, result, `Request ${decision === 'approve' ? 'approved' : 'rejected'} successfully`);
  } catch (error) {
    if (error.statusCode) return errorResponse(res, error.message, error.statusCode);
    next(error);
  }
});

// Req. 41: an advising student opens one of their own requests: the same details (current slot, alternatives, the
// approved slot), read-only. A request that is not theirs answers 404.
router.get('/my-requests/:id', auth, role(['STUDENT']), async (req, res, next) => {
  try {
    const result = await service.getRequestDetails(req.params.id, req.user);
    return successResponse(res, result, 'Slot change request details fetched');
  } catch (error) {
    if (error.statusCode) return errorResponse(res, error.message, error.statusCode);
    next(error);
  }
});

router.get('/', auth, role(['COORDINATOR']), controller.getAll);

module.exports = router;
