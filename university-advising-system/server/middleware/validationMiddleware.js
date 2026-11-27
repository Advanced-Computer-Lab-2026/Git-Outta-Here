// Requirements: 1, 2 — request body validation

const validate = (schemaFn) => {
  return (req, res, next) => {
    const validationResult = schemaFn(req.body);
    if (!validationResult.isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationResult.errors
      });
    }
    next();
  };
};

module.exports = validate;
