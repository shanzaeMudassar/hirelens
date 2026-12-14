const multer = require('multer');
const { env } = require('../config/env');
const logger = require('../utils/logger');

function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Something went wrong';
  let { details } = err;

  if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large. Please upload a smaller file.'
        : err.code === 'LIMIT_UNEXPECTED_FILE'
          ? `Unexpected file field "${err.field}". Use "resume" for PDFs and "image" for pictures.`
          : err.message;
  } else if (err.name === 'ValidationError' && err.errors) {
    status = 400;
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = `Validation failed: ${details.map((d) => d.message).join(', ')}`;
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid value for ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {
    status = 409;
    const fields = Object.keys(err.keyValue || err.keyPattern || {});
    message = fields.some((f) => f.includes('candidate.email'))
      ? 'You have already applied for this job with this email address.'
      : fields.includes('email')
        ? 'An account with this email already exists.'
        : `Duplicate value for ${fields.join(', ')}`;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON in request body.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large.';
  }

  if (status >= 500) logger.error(`${req.method} ${req.originalUrl} ->`, err);

  const body = { success: false, message: status >= 500 && env.isProd ? 'Internal server error' : message };
  if (details) body.details = details;
  if (!env.isProd && status >= 500) body.stack = err.stack;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
