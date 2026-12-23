function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  const message = error.type === "entity.parse.failed"
    ? "Invalid JSON request body."
    : error.type === "entity.too.large"
      ? "Request body is too large."
      : status === 500
        ? "An unexpected server error occurred."
        : error.message;
  res.status(status).json({ error: message });
}

module.exports = { errorHandler };
