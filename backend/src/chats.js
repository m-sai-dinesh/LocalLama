import { Router } from 'express'
import mongoose from 'mongoose'
import {
  buildContext,
  CONTEXT_TOKENS,
  fitsContext,
  fittingLength,
  RESPONSE_TOKENS,
} from './context.js'
import { HttpError, readText } from './input.js'
import { isCloud, listLoaded, loadModel, OllamaError, streamReply } from './ollama.js'
import { addMissingCodes, Chat, isCode, Query, Response } from './schemas.js'

const TITLE_LENGTH = 120

const readQuery = (value) => {
  const text = readText(value, 'text')
  if (!fitsContext(text)) {
    throw new HttpError(
      413,
      `It is too long for the model. Shorten it to about ${fittingLength(text).toLocaleString('en')} characters.`,
    )
  }
  return text
}

const found = (value) => {
  if (!value) throw new HttpError(404, 'This chat no longer exists.')
  return value
}

const toMessage = (role, { _id, text, createdAt, modelId, stats }) => ({
  id: _id,
  role,
  text,
  createdAt,
  modelId,
  stats,
})

const toSummary = ({ code, title, modelId, pinned, lastMessageAt }) => ({
  id: code,
  title,
  modelId,
  pinned: Boolean(pinned), // chats from before pinning have no value
  lastMessageAt,
})

/** The conversation as [{ query, response? }], oldest first. */
const loadTurns = async (chatId) => {
  const [queries, responses] = await Promise.all([
    Query.find({ chat: chatId }).sort({ createdAt: 1, _id: 1 }).lean(),
    Response.find({ chat: chatId }).lean(),
  ])
  const byQuery = new Map(responses.map((response) => [String(response.query), response]))
  return queries.map((query) => ({ query, response: byQuery.get(String(query._id)) }))
}

const touch = (chatId, lastMessageAt) =>
  Chat.findByIdAndUpdate(chatId, { $set: { lastMessageAt } }).lean()

// Replies being written right now: query id -> AbortController.
const running = new Map()
// Why a reply was cut off, when the person asked for it. Otherwise the chat was deleted.
const STOPPED = 'stopped'

export const chats = Router()

let codesReady
chats.use(async (req, res, next) => {
  codesReady ??= addMissingCodes().catch((error) => {
    codesReady = undefined
    throw error
  })
  await codesReady
  next()
})

chats.param('id', async (req, res, next, id) => {
  req.chat = found(isCode(id) && (await Chat.findOne({ code: id }).lean()))
  next()
})

// Recent chats, newest first, without their messages.
chats.get('/', async (req, res) => {
  const list = await Chat.find().sort({ lastMessageAt: -1 }).lean()
  res.json(list.map(toSummary))
})

// Deletes every chat. Unfinished replies are stopped, so none is saved afterwards.
chats.delete('/', async (req, res) => {
  for (const reply of running.values()) reply.abort()
  const { deletedCount } = await Chat.deleteMany()
  await Promise.all([Query.deleteMany(), Response.deleteMany()])
  res.json({ deleted: deletedCount })
})

// `replying` tells a page opened halfway through that a reply is on its way.
chats.get('/:id', async (req, res) => {
  const turns = await loadTurns(req.chat._id)
  res.json({
    ...toSummary(req.chat),
    replying: turns.some(({ query }) => running.has(String(query._id))),
    messages: turns.flatMap(({ query, response }) => [
      toMessage('user', query),
      ...(response ? [toMessage('assistant', response)] : []),
    ]),
  })
})

// A chat starts with its first query, which also gives it its title.
chats.post('/', async (req, res) => {
  const modelId = readText(req.body?.modelId, 'modelId')
  const text = readQuery(req.body?.text)
  const chatId = new mongoose.Types.ObjectId()
  // Query first: if the second write fails, no empty chat shows up in the list.
  const query = await Query.create({ chat: chatId, text })
  const chat = await Chat.create({
    _id: chatId,
    title: text.split('\n')[0].slice(0, TITLE_LENGTH),
    modelId,
  })
  res.status(201).json({ ...toSummary(chat), messages: [toMessage('user', query)] })
})

/** The changes in a request to a chat: any of { modelId, title, pinned }. */
const readChanges = ({ modelId, title, pinned } = {}) => {
  const changes = {}
  if (modelId !== undefined) changes.modelId = readText(modelId, 'modelId')
  if (title !== undefined) changes.title = readText(title, 'title').slice(0, TITLE_LENGTH)
  if (pinned !== undefined) {
    if (typeof pinned !== 'boolean') throw new HttpError(400, 'pinned must be true or false.')
    changes.pinned = pinned
  }
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send a modelId, title or pinned to change.')
  }
  return changes
}

chats.patch('/:id', async (req, res) => {
  const changes = readChanges(req.body)
  const chat = await Chat.findByIdAndUpdate(
    req.chat._id,
    { $set: changes },
    { returnDocument: 'after' },
  ).lean()
  res.json(toSummary(found(chat)))
})

// Deletes one chat with its messages. The chat goes first, so that a reply that is just
// being saved can tell that it is gone.
chats.delete('/:id', async (req, res) => {
  const chatId = req.chat._id
  await Chat.deleteOne({ _id: chatId })
  for (const queryId of await Query.distinct('_id', { chat: chatId })) {
    running.get(String(queryId))?.abort()
  }
  await Promise.all([Query.deleteMany({ chat: chatId }), Response.deleteMany({ chat: chatId })])
  res.json({ deleted: 1 })
})

chats.post('/:id/queries', async (req, res) => {
  const text = readQuery(req.body?.text)
  const createdAt = new Date()
  found(await touch(req.chat._id, createdAt))
  const query = await Query.create({ chat: req.chat._id, text, createdAt })
  res.status(201).json(toMessage('user', query))
})

/**
 * Asks the model to answer a saved query and streams the reply as one JSON
 * object per line: { state } while the model is 'loading' or 'thinking', { text }
 * pieces, then { done, cut } with the saved response, or { error }. A reply that is
 * stopped is saved as far as it got; { stopped } means there was nothing to save.
 *
 * With { regenerate: true } it answers the newest query again. The old reply is
 * only replaced once the new one is complete.
 */
chats.post('/:id/queries/:queryId/response', async (req, res) => {
  const { chat } = req
  const turns = await loadTurns(chat._id)
  const index = turns.findIndex(({ query }) => String(query._id) === req.params.queryId)
  if (index === -1) throw new HttpError(404, 'This message no longer exists.')
  const { query, response: previous } = turns[index]
  const regenerate = req.body?.regenerate === true
  if (previous && !regenerate) throw new HttpError(409, 'This message already has a reply.')
  if (regenerate && index < turns.length - 1) {
    throw new HttpError(409, 'Only the latest reply can be written again.')
  }
  const key = String(query._id)
  if (running.has(key)) throw new HttpError(409, 'This reply is already being written.')
  const writing = new AbortController()
  const { signal } = writing
  running.set(key, writing)

  res.type('application/x-ndjson')
  res.set('Cache-Control', 'no-store')
  res.flushHeaders()
  // If the page is closed, carry on, so the reply is there when it is reopened.
  const send = (event) => {
    if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`)
  }

  let text = ''
  let end = {}
  const write = async () => {
    if (!isCloud(chat.modelId)) {
      const loaded = await listLoaded()
      if (!loaded.some((model) => model.id === chat.modelId)) {
        send({ state: 'loading' })
        await loadModel(chat.modelId, CONTEXT_TOKENS, signal)
      }
    }
    send({ state: 'thinking' })

    const parts = streamReply({
      modelId: chat.modelId,
      messages: buildContext([...turns.slice(0, index), { query }]),
      contextTokens: CONTEXT_TOKENS,
      responseTokens: RESPONSE_TOKENS,
      signal,
    })
    for await (const part of parts) {
      if (part.end) end = part.end
      else {
        text += part.text
        send(part)
      }
    }
  }

  try {
    await write().catch((error) => {
      // Stopping cuts the connection to Ollama, which shows up here as an error.
      if (signal.reason !== STOPPED) throw error
    })
    if (signal.aborted && signal.reason !== STOPPED) throw new OllamaError('This chat was deleted.')
    if (!text.trim()) {
      if (signal.aborted) return send({ stopped: true })
      throw new OllamaError('The model sent back an empty reply.')
    }

    const response = await Response.findOneAndUpdate(
      { query: query._id },
      {
        $set: {
          chat: chat._id,
          modelId: chat.modelId,
          text: text.trim(),
          createdAt: new Date(),
          ...(end.stats && { stats: end.stats }),
        },
        ...(!end.stats && { $unset: { stats: 1 } }),
      },
      { upsert: true, returnDocument: 'after' },
    ).lean()
    if (!(await touch(chat._id, response.createdAt))) {
      // The chat was deleted while its reply was being saved.
      await Response.deleteOne({ _id: response._id })
      throw new OllamaError('This chat was deleted.')
    }
    send({ done: toMessage('assistant', response), cut: Boolean(end.cut) })
  } catch (error) {
    if (!(error instanceof OllamaError)) console.error(error)
    send({
      error: error instanceof OllamaError ? error.message : 'The reply could not be saved.',
    })
  } finally {
    running.delete(key)
    res.end()
  }
})

// Stops the model. The request that is streaming the reply then saves what there is.
chats.post('/:id/queries/:queryId/stop', (req, res) => {
  running.get(req.params.queryId)?.abort(STOPPED)
  res.json({ ok: true })
})
