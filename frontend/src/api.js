const OFFLINE = 'Can’t reach the server. Check that the backend is running.'

async function request(path, method = 'GET', body) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error(OFFLINE)
  }
  // The API always answers in JSON; anything else is the proxy failing to reach it.
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw Object.assign(new Error(data?.error ?? OFFLINE), { gone: response.status === 404 && data !== null })
  }
  return data
}

/** Reads an answer that arrives as one JSON object per line. */
async function* stream(path, body, signal) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch {
    throw new Error(OFFLINE)
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error ?? OFFLINE)
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let finished = false
  while (!finished) {
    const { value, done } = await reader.read().catch(() => ({ done: true }))
    if (done) throw new Error('The connection to the backend was lost.')
    const lines = (buffer + value).split('\n')
    buffer = lines.pop()
    for (const event of lines.map((line) => JSON.parse(line))) {
      if (event.error) throw new Error(event.error)
      yield event
      if (event.done || event.stopped) finished = true
    }
  }
}

/** The installed models: { models, problem }. */
export const listModels = () => request('/models')

/** Brings a model into memory, so the first reply starts sooner. */
export const loadModel = (modelId) => request('/models/load', 'POST', { modelId })

export const unloadModel = (modelId) => request('/models/unload', 'POST', { modelId })

/** Deletes a model from this computer and returns the new list. */
export const deleteModel = (modelId) => request('/models', 'DELETE', { modelId })

/** Yields { status, completed, total }, then { done } with the new list. */
export const downloadModel = (modelId, signal) => stream('/models/pull', { modelId }, signal)

/** Readings of this computer and of the models in memory. */
export const getSystem = () => request('/system')

/** Recent chats, newest first, without their messages. */
export const listChats = () => request('/chats')

export const getChat = (id) => request(`/chats/${id}`)

/** Deletes every chat. */
export const deleteChats = () => request('/chats', 'DELETE')

export const createChat = (modelId, text) => request('/chats', 'POST', { modelId, text })

export const addQuery = (id, text) => request(`/chats/${id}/queries`, 'POST', { text })

/** Changes any of { modelId, title, pinned }. */
export const changeChat = (id, changes) => request(`/chats/${id}`, 'PATCH', changes)

/** Deletes one chat. It is fine if it is gone already, for example from another tab. */
export const deleteChat = (id) =>
  request(`/chats/${id}`, 'DELETE').catch((error) => {
    if (!error.gone) throw error
  })

/**
 * Asks for the reply to a saved query. Yields { state } while the model gets ready,
 * { text } pieces as it writes, then { done, cut } with the saved reply, or
 * { stopped } if it was stopped before there was anything to save.
 */
export const streamReply = (chatId, queryId, regenerate = false) =>
  stream(`/chats/${chatId}/queries/${queryId}/response`, { regenerate })

/** Stops a reply. What was written so far is saved. */
export const stopReply = (chatId, queryId) => request(`/chats/${chatId}/queries/${queryId}/stop`, 'POST')
