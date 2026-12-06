// Requirements: none — an error a service throws to answer a request with a given status

class ServiceError extends Error {
  constructor(statusCode, message, details = []) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

module.exports = ServiceError;
