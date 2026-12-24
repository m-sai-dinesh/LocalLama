/** An error whose message is meant for the person using the app. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Only plain strings get through, so a request can't smuggle in query operators.
export const readText = (value, name) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${name} must be a non-empty string.`)
  }
  return value.trim()
}
