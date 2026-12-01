class ValidationError extends Error {}
class ForbiddenError extends Error {}
class NotFoundError extends Error {}
class ConflictError extends Error {}

const ERROR_STATUS_MAP = [
  [ValidationError, 400],
  [ForbiddenError, 403],
  [NotFoundError, 404],
  [ConflictError, 409],
];

const errorHandler = (err, req, res, next) => {
  const matched = ERROR_STATUS_MAP.find(([ErrorClass]) => err instanceof ErrorClass);
  if (matched) {
    return res.status(matched[1]).json({ error: err.message });
  }

  console.error(err);

  return res.status(500).json({
    error: 'Internal server error',
  });
};

module.exports = errorHandler;
module.exports.ValidationError = ValidationError;
module.exports.ForbiddenError = ForbiddenError;
module.exports.NotFoundError = NotFoundError;
module.exports.ConflictError = ConflictError;
