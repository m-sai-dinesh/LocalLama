import { HttpError } from './input.js'

const readHosts = () =>
  (process.env.ALLOWED_HOSTS ?? '').split(',').map((host) => host.trim().toLowerCase()).filter(Boolean)

/**
 * Answers only requests for this computer's own address. Without this, a website
 * could point its own name at 127.0.0.1 and read the chats through the browser.
 */
export const checkHost = () => {
  const allowed = new Set(['localhost', '127.0.0.1', '[::1]', ...readHosts()])
  return (req, res, next) => {
    if (allowed.has(req.hostname?.toLowerCase())) return next()
    throw new HttpError(403, 'This address isn’t allowed. Add it to ALLOWED_HOSTS in backend/.env.')
  }
}

// The page may only load its own files, and only talk to this server and to the
// service that turns a position into a city name (frontend/src/profile.js).
const POLICY = [
  "default-src 'self'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' https://api-bdc.io",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export const setSecurityHeaders = (req, res, next) => {
  res.set({ 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff' })
  next()
}
