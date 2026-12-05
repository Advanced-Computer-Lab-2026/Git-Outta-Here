// Requirements: none — wraps a controller action that returns data or throws a service error

/** Sends { success, data } for an async action, or a structured error for errors that carry a statusCode. */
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

module.exports = handle;
