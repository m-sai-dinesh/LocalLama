import './env.js'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { createApp } from './app.js'
import { loadModels } from './ollama.js'

// `npm start` serves the built app as well, at the address it has in development.
// Browsers keep settings per address, so the name, theme and location stay.
const servesApp = process.argv.includes('--serve-app')
const FRONTEND = fileURLToPath(new URL('../../frontend/dist', import.meta.url))
const PORT = Number(process.env.PORT) || (servesApp ? 5173 : 4000)
// There are no accounts, so by default only this computer can connect.
const HOST = process.env.HOST || '127.0.0.1'
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/localbot'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

if (servesApp && !existsSync(FRONTEND)) {
  console.error('The app isn’t built yet. Run `npm run build` first.')
  process.exit(1)
}

const { models, problem } = await loadModels()
console.log(problem ?? `Models from Ollama: ${models.map((m) => m.name).join(', ')}`)

// Start answering right away. Until MongoDB is up, requests get a clear message.
createApp(servesApp ? FRONTEND : undefined).listen(PORT, HOST, (error) => {
  if (error) {
    console.error(`Could not start on port ${PORT}: ${error.message}`)
    process.exit(1)
  }
  const address = `http://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}`
  console.log(servesApp ? `LocalLama is ready at ${address}` : `API running at ${address}`)
})

// The local database can take a while to start, so keep trying.
let explained = false
while (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 })
  } catch (error) {
    if (!explained) {
      // The message names the host but not the password in the URI.
      console.log(`Waiting for MongoDB. It may still be starting or downloading. (${error.message})`)
      explained = true
    }
    await wait(1000)
  }
}
console.log('Connected to MongoDB.')
