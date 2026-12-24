// Runs a local MongoDB for development and keeps its files in backend/data.
// The first start downloads MongoDB, so it takes a few minutes.
// Not needed if you set MONGODB_URI or already run MongoDB on port 27017.
import '../src/env.js'
import { mkdirSync } from 'node:fs'
import { connect } from 'node:net'
import { fileURLToPath } from 'node:url'
import { MongoMemoryServer } from 'mongodb-memory-server'

const PORT = 27017
const HOST = '127.0.0.1'

const isPortInUse = () =>
  new Promise((resolve) => {
    const socket = connect(PORT, HOST)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })

if (process.env.MONGODB_URI) {
  console.log('MONGODB_URI is set, so no local database is needed.')
} else if (await isPortInUse()) {
  console.log(`Using the MongoDB that is already running on port ${PORT}.`)
} else {
  const dbPath = fileURLToPath(new URL('../data', import.meta.url))
  mkdirSync(dbPath, { recursive: true })

  console.log('Starting MongoDB. The first time, this downloads about 900 MB, so please wait…')
  // Despite the package name, this is a regular mongod writing to disk.
  const server = await MongoMemoryServer.create({
    instance: { port: PORT, ip: HOST, dbPath, storageEngine: 'wiredTiger' },
  })
  console.log(`MongoDB is running on port ${PORT}. Data is saved in ${dbPath}`)

  const stop = async () => {
    await server.stop({ doCleanup: false })
    process.exit(0)
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}
