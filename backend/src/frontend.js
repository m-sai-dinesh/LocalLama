import express, { Router } from 'express'
import { join } from 'node:path'

/** Serves the app as built by `npm run build`. Every address without a file opens the app. */
export const serveFrontend = (folder) => {
  const router = Router()
  // The names of built files change with their contents, so they can be kept for good.
  router.use('/assets', express.static(join(folder, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
  router.use(express.static(folder))
  router.get(/^\/(?!api\/)/, (req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: folder })
  })
  return router
}
