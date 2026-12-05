/** Error carrying an HTTP status, honoured by errorMiddleware. */
export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}
