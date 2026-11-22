class ValidationError extends Error {}

const errorHandler = (err, req, res, next) => {
  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};

module.exports = errorHandler;
module.exports.ValidationError = ValidationError;
