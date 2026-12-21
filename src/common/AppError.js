class AppError extends Error {
  /**
   * @param {string} message Human-readable message sent to the client.
   * @param {number} statusCode HTTP status.
   * @param {string} [code] Stable machine-readable code clients can branch on
   *   (e.g. EMAIL_NOT_VERIFIED). Omitted from the response when not set.
   */
  constructor(message, statusCode = 500, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

module.exports = AppError;
