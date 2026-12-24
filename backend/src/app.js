import express from 'express'
import mongoose from 'mongoose'
import { chats } from './chats.js'
import { serveFrontend } from './frontend.js'
import { models } from './models.js'
import { OllamaError } from './ollama.js'
import { checkHost, setSecurityHeaders } from './security.js'
import { getSystem } from './system.js'

// Without this, requests would hang while Mongoose waits for a connection.
const needsDatabase = (req, res, next) => {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) return next()
  res.status(503).json({ error: 'The database isn’t ready yet.' })
}

/** The API and, if `frontend` is the folder of a built app, the app itself. */
export const createApp = (frontend) => {
  const app = express()

  app.disable('x-powered-by')
  app.use(setSecurityHeaders, checkHost())
  app.use(express.json({ limit: '1mb' }))
  app.use('/api/chats', needsDatabase, chats)
  app.use('/api/models', models)
  app.get('/api/system', async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await getSystem())
  })

  if (frontend) app.use(serveFrontend(frontend))

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found.' })
  })

  // Express recognises error handlers by their four arguments.
  app.use((error, req, res, next) => {
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'This message is too long to save.' })
    }
    if (error instanceof OllamaError) {
      return res.status(502).json({ error: error.message })
    }
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(error)
    res.status(500).json({ error: 'Something went wrong on the server. Check the backend log.' })
  })

  return app
}
