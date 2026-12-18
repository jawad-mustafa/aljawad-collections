const { ValidationError, UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');
const multer = require('multer');
const { ApiError } = require('../utils/http');

function notFoundRoute(req, res, next) {
  next(new ApiError(404, `Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';
  let details = err.details;

  if (err instanceof UniqueConstraintError) {
    status = 409;
    message = err.errors?.[0]?.message || 'This already exists';
  } else if (err instanceof ValidationError) {
    status = 400;
    message = err.errors?.[0]?.message || 'Some fields are not valid';
    details = err.errors?.map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof ForeignKeyConstraintError) {
    status = 409;
    message = 'This item is linked to other records';
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be smaller than 3 MB' : err.message;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  }

  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message, ...(details && { details }) });
}

module.exports = { notFoundRoute, errorHandler };
