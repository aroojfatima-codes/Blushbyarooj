// Turns every error into { success: false, message } with a status code the
// frontend can act on, and a message a shopper can understand.
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message;

  if (err.name === 'CastError') {
    statusCode = 404;
    message = 'We could not find that item';
  } else if (err.code === 11000) {
    statusCode = 409;
    message = `That ${Object.keys(err.keyValue || { value: 1 })[0]} is already in use`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map((e) => e.message).join('. ');
  } else if (err.name === 'MulterError') {
    statusCode = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'That image is larger than 2 MB' : err.message;
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'The request was not valid JSON';
  }

  // Unexpected failures are logged in full but described simply to the shopper
  if (!err.statusCode && statusCode >= 500) {
    console.error(err);
    message = 'Something went wrong on our side. Please try again.';
  }

  res.status(statusCode).json({ success: false, message, ...(err.field && { field: err.field }) });
};

module.exports = errorHandler;
