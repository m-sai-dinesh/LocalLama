import { Router } from 'express'
import { CONTEXT_TOKENS } from './context.js'
import { readText } from './input.js'
import {
  deleteModel,
  getModels,
  loadModel,
  loadModels,
  OllamaError,
  pullModel,
  unloadModel,
} from './ollama.js'

export const models = Router()

models.get('/', async (req, res) => {
  res.json(await getModels())
})

// The app asks for this at the first letter of a message, so that the model is
// ready, or nearly, by the time it is sent. It then stays in memory.
models.post('/load', async (req, res) => {
  await loadModel(readText(req.body?.modelId, 'modelId'), CONTEXT_TOKENS)
  res.json({ ok: true })
})

models.post('/unload', async (req, res) => {
  await unloadModel(readText(req.body?.modelId, 'modelId'))
  res.json({ ok: true })
})

models.delete('/', async (req, res) => {
  await deleteModel(readText(req.body?.modelId, 'modelId'))
  res.json(await loadModels())
})

/**
 * Downloads a model. Streams one JSON object per line: { status, completed, total }
 * while it runs, then { done } with the new list, or { error }.
 */
models.post('/pull', async (req, res) => {
  const modelId = readText(req.body?.modelId, 'modelId')
  // Leaving the page stops the download. Ollama keeps the finished parts, so
  // downloading the same model again carries on from there.
  const stop = new AbortController()
  res.once('close', () => stop.abort())

  res.type('application/x-ndjson')
  res.set('Cache-Control', 'no-store')
  res.flushHeaders()
  const send = (event) => {
    if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`)
  }
  try {
    for await (const progress of pullModel(modelId, stop.signal)) send(progress)
    send({ done: await loadModels() })
  } catch (error) {
    if (!(error instanceof OllamaError)) console.error(error)
    send({ error: error instanceof OllamaError ? error.message : 'The download failed.' })
  }
  res.end()
})
