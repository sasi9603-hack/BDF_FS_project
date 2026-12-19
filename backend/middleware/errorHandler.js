const multer = require('multer');
const { appendLog } = require('../services/fileService');

const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

const errorHandler = async (err, req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors || undefined;

  // Multer file upload errors
  if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Uploaded PDF exceeds the maximum allowed file size';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected file field. Upload PDF using field name "pdf"';
    } else {
      message = `File upload error: ${err.message}`;
    }
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
  }

  // SQLite constraint errors
  if (err.code === 'SQLITE_CONSTRAINT' || err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    statusCode = 409;
    message = 'Database constraint violation: duplicate or invalid reference';
  } else if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    statusCode = 400;
    message = 'Referenced record does not exist';
  }

  // Mongoose errors (ready for Phase 2)
  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid identifier format for field "${err.path}"`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `Duplicate value for "${field}"`;
  }

  // Write error details to file
  const logEntry = [
    `[${new Date().toISOString()}] ${statusCode} ${req.method} ${req.originalUrl}`,
    `User: ${req.user ? `${req.user.id} (${req.user.role})` : 'unauthenticated'}`,
    `Message: ${err.message}`,
    `Stack: ${err.stack || 'N/A'}`,
    '---',
  ].join('\n');
  await appendLog('error.log', logEntry);

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[ErrorHandler]', err);
  }

  // Never leak internal error stack or details for 500 in production
  const safeMessage =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal Server Error'
      : message;

  const response = { success: false, message: safeMessage };
  if (errors) response.errors = errors;
  return res.status(statusCode).json(response);
};

module.exports = { notFoundHandler, errorHandler };
