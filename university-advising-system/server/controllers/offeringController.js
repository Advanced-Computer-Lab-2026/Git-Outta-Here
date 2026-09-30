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

exports.createOffering = handle(async (req) => ({
  status: 201,
  data: await offeringService.createOffering(req.body, req.user._id),
}));