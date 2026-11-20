// Requirements: 22–27 — course offerings and slots

const offeringService = require('../services/offeringService');

// Wraps an async action: sends { success, data } or a structured error for known service errors.
const handle = (action) => async (req, res, next) => {
  try {
    const { status = 200, data } = await action(req);
    res.status(status).json({ success: true, data });
  } catch (err) {
    if (err.statusCode) {
      return res
        .status(err.statusCode)
        .json({ success: false, message: err.message, details: err.details || [] });
    }
    return next(err);
  }
};

// Req. 22
exports.createOffering = handle(async (req) => ({
  status: 201,
  data: await offeringService.createOffering(req.body, req.user._id),
}));

// Requirement 75: View course offerings with published status
// Needed so non-administrators (Students, Advisors, Coordinators) only see finalized/published offerings
exports.getOfferings = handle(async (req) => {
  const isRestrictedRole = req.user && req.user.role !== 'ADMINISTRATOR';
  const status = isRestrictedRole ? 'published' : req.query.status;

  return {
    data: await offeringService.listOfferings({
      termId: req.query.termId,
      termName: req.query.termName || req.query.term,
      major: req.query.major,
      semester: req.query.semester,
      status,
      skipConflicts: req.query.skipConflicts === 'true',
    }),
  };
});

// Req. 23
exports.getOfferingById = handle(async (req) => {
  const details = await offeringService.getOfferingDetails(req.params.id);
  const isRestrictedRole = req.user && req.user.role !== 'ADMINISTRATOR';
  if (isRestrictedRole && details.publicationStatus !== 'published') {
    throw new (require('../services/offeringService').ServiceError)(404, 'Course offering not found.');
  }
  return { data: details };
});

// Req. 26
exports.deleteOffering = handle(async (req) => ({
  data: await offeringService.deleteOffering(req.params.id),
}));

// Req. 26
exports.deleteSlot = handle(async (req) => ({
  data: await offeringService.deleteSlot(req.params.id, req.params.slotId),
}));

// Req. 27
exports.togglePublicationStatus = handle(async (req) => ({
  data: await offeringService.updatePublicationStatus(req.params.id, req.body.status),
}));

// Req. 25
exports.updateOffering = handle(async (req) => ({
  data: await offeringService.updateOffering(req.params.id, req.body),
}));

// Req. 25
exports.updateSlot = handle(async (req) => ({
  data: await offeringService.updateSlot(req.params.id, req.params.slotId, req.body),
}));

// Req. 22
exports.createSlot = handle(async (req) => ({
  status: 201,
  data: await offeringService.createSlot(req.params.id, req.body),
}));

// Req. 23
exports.getOfferingSlots = handle(async (req) => {
  const details = await offeringService.getOfferingDetails(req.params.id);
  const isRestrictedRole = req.user && req.user.role !== 'ADMINISTRATOR';
  if (isRestrictedRole && details.publicationStatus !== 'published') {
    throw new (require('../services/offeringService').ServiceError)(404, 'Course offering not found.');
  }
  return { data: details.slots || [] };
});

// Req. 24
exports.duplicateOfferings = handle(async (req) => {
  let { sourceYear, sourceSeason, sourceTermId, targetTermId } = req.body;
  if (!targetTermId) {
    throw new (require('../services/offeringService').ServiceError)(400, 'targetTermId is required.');
  }
  if (!sourceTermId && (!sourceYear || !sourceSeason)) {
    throw new (require('../services/offeringService').ServiceError)(
      400,
      'Either sourceTermId or both sourceYear and sourceSeason are required.'
    );
  }
  const data = await offeringService.duplicateOfferings(
    { sourceYear, sourceSeason, sourceTermId, targetTermId },
    req.user._id
  );
  return { status: 200, data };
});
