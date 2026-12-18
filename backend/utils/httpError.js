// Throw from any controller: `throw httpError(404, 'Product not found')`
const httpError = (statusCode, message, extra = {}) =>
  Object.assign(new Error(message), { statusCode, ...extra });

module.exports = httpError;
