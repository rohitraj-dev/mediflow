// Central error handler — mount last, after all routes.
// Any `next(err)` call, or a thrown error inside an async route wrapped
// with a try/catch, ends up here.
export function errorHandler(err, req, res, next) {
  console.error(`[error] ${req.method} ${req.originalUrl} —`, err.message);

  const status = err.status || err.statusCode || 500;
  const payload = {
    error: err.publicMessage || err.message || 'Internal server error',
  };

  if (process.env.NODE_ENV !== 'production' && err.stack) {
    payload.stack = err.stack;
  }

  res.status(status).json(payload);
}

// Small helper so route handlers don't need repetitive try/catch blocks.
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
