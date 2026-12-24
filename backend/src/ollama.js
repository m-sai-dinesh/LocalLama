import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** Turns the table printed by `ollama list` into models. */
export const parseModels = (output) =>
  output
    .split(/\r?\n/)
    .slice(1) // the header row
    .filter((line) => line.trim())
    .map((line) => {
      const [name] = line.trim().split(/\s{2,}/)
      return { id: name, name }
    })

const explain = (error) => {
  if (error.code === 'ENOENT') return 'Ollama isn’t installed, or isn’t on your PATH.'
  if (error.killed) return 'Ollama took too long to answer.'
  return `Ollama reported a problem: ${(error.stderr || error.message).trim()}`
}

let loaded = { models: [], problem: null }

export async function loadModels() {
  try {
    const { stdout } = await run('ollama', ['list'], { timeout: 15_000, windowsHide: true })
    const models = parseModels(stdout)
    loaded = {
      models,
      problem: models.length ? null : 'Ollama has no models yet. Download one with “ollama pull”.',
    }
  } catch (error) {
    loaded = { models: [], problem: explain(error) }
  }
  return loaded
}

/** The last list. Asks Ollama again only if that came back empty. */
export const getModels = async () => (loaded.models.length ? loaded : loadModels())

/** A problem worth showing to the person as it is. */
export class OllamaError extends Error {}

const getUrl = () => process.env.OLLAMA_URL || 'http://127.0.0.1:11434'

async function* readLines(body) {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    yield* lines
  }
  yield buffer
}

/** Models with this ending run on Ollama's servers, not on this computer. */
export const isCloud = (modelId) => /[-:]cloud$/.test(modelId)

/** Calls the Ollama API and turns every failure into an OllamaError. */
async function call(path, { method = 'POST', body, signal } = {}) {
  let response
  try {
    response = await fetch(`${getUrl()}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new OllamaError('Can’t reach Ollama. Check that it is running.')
  }
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}))
    throw new OllamaError(`Ollama reported a problem: ${error ?? response.status}`)
  }
  return response
}

/** Yields each JSON object of a streaming answer. */
async function* readEvents(response, interrupted) {
  try {
    for await (const line of readLines(response.body)) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.error) throw new OllamaError(`Ollama reported a problem: ${event.error}`)
      yield event
    }
  } catch (error) {
    if (error instanceof OllamaError) throw error
    throw new OllamaError(interrupted)
  }
}

/** The models in memory now, with the bytes each one uses. */
export async function listLoaded() {
  const response = await call('/api/ps', { method: 'GET', signal: AbortSignal.timeout(4000) })
  const { models } = await response.json()
  return (models ?? []).map(({ name, size = 0, size_vram: vram = 0, expires_at: expiresAt }) => ({
    id: name,
    ram: Math.max(0, size - vram),
    vram,
    expiresAt,
  }))
}

// By default Ollama drops a model after five idle minutes. This keeps it in memory
// until it is unloaded here, or Ollama quits or needs the room for another model.
const FOREVER = -1

// Ollama loads a model again when the context size changes, so it has to match chats.
export const loadModel = async (modelId, contextTokens, signal) => {
  const body = { model: modelId, stream: false, keep_alive: FOREVER, options: { num_ctx: contextTokens } }
  await (await call('/api/generate', { body, signal })).text()
}

export const unloadModel = async (modelId) => {
  const body = { model: modelId, stream: false, keep_alive: 0 }
  await (await call('/api/generate', { body })).text()
}

export const deleteModel = async (modelId) => {
  await (await call('/api/delete', { method: 'DELETE', body: { model: modelId } })).text()
}

/** Downloads a model. Yields { status, completed, total }, in bytes. */
export async function* pullModel(modelId, signal) {
  const response = await call('/api/pull', { body: { model: modelId }, signal })
  for await (const { status, completed, total } of readEvents(response, 'The download was interrupted.')) {
    yield { status, completed, total }
  }
}

const readStats = ({ prompt_eval_count, eval_count, eval_duration }) =>
  eval_count && eval_duration
    ? {
        promptTokens: prompt_eval_count,
        replyTokens: eval_count,
        tokensPerSecond: eval_count / (eval_duration / 1e9),
      }
    : null

/**
 * Streams a reply. Yields `{ text }` pieces, then `{ end: { cut, stats } }`, where
 * `cut` means it ran into the length limit. Aborting `signal` stops the model.
 */
export async function* streamReply({ modelId, messages, contextTokens, responseTokens, signal }) {
  const response = await call('/api/chat', {
    signal,
    body: {
      model: modelId,
      messages,
      // Hidden reasoning would use up most of a small context.
      think: false,
      keep_alive: FOREVER,
      options: { num_ctx: contextTokens, num_predict: responseTokens },
    },
  })
  for await (const part of readEvents(response, 'Ollama stopped before the reply was finished.')) {
    if (part.message?.content) yield { text: part.message.content }
    if (part.done) yield { end: { cut: part.done_reason === 'length', stats: readStats(part) } }
  }
}
