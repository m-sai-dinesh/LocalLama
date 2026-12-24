import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, beforeEach, test } from 'node:test'
import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { addMissingCodes, Chat, Query, Response } from '../src/schemas.js'

// A throwaway database and a pretend Ollama, so tests never touch your chats.
let mongo, server, ollama, api, base
let asked // the last request the pretend Ollama received
let answer // how it responds
let loaded // the models it has in memory
let calls // every path it was asked for
let kept // how long it was told to keep each model, in the order asked

const listen = async (handler) => {
  const s = createServer(handler).listen(0, '127.0.0.1')
  await new Promise((resolve) => s.once('listening', resolve))
  return [s, `http://127.0.0.1:${s.address().port}`]
}

const line = (value) => `${JSON.stringify(value)}\n`

before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  await Promise.all([Chat.init(), Query.init(), Response.init()])
  let url
  ;[ollama, process.env.OLLAMA_URL] = await listen(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls.push(req.url)
    if (body) kept.push(JSON.parse(body).keep_alive)
    if (req.url === '/api/ps') {
      res.end(JSON.stringify({ models: loaded.map((name) => ({ name, size: 300, size_vram: 100 })) }))
    } else if (req.url === '/api/chat') {
      asked = JSON.parse(body)
      answer(res)
    } else if (req.url === '/api/pull') {
      res.end(line({ status: 'pulling', total: 10, completed: 5 }) + line({ status: 'success' }))
    } else {
      const { model, keep_alive } = JSON.parse(body)
      if (keep_alive === 0) loaded = loaded.filter((name) => name !== model)
      else loaded.push(model)
      res.end('{}')
    }
  })
  ;[server, url] = await listen(createApp())
  api = `${url}/api`
  base = `${api}/chats`
})

after(async () => {
  server?.close()
  ollama?.close()
  await mongoose.disconnect()
  await mongo?.stop()
})

beforeEach(async () => {
  asked = null
  calls = []
  kept = []
  loaded = ['model-a', 'model-b']
  answer = (res) => {
    // Split mid-line, as real network chunks are.
    const reply = line({ message: { content: 'Hel' } }) + line({ message: { content: 'lo ✓' } })
    res.write(reply.slice(0, 20))
    setTimeout(() => res.end(reply.slice(20) + line({ done: true, done_reason: 'stop' })), 10)
  }
  await Promise.all([Chat.deleteMany(), Query.deleteMany(), Response.deleteMany()])
})

const call = async (path, method = 'GET', body) => {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  return { status: response.status, data: await response.json() }
}

const start = async (text, modelId = 'model-a') =>
  (await call('', 'POST', { text, modelId })).data

const reply = async (chatId, queryId, body) => {
  const response = await fetch(`${base}/${chatId}/queries/${queryId}/response`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, events: text.trim().split('\n').map((l) => JSON.parse(l)) }
}

test('starts empty', async () => {
  assert.deepEqual(await call(''), { status: 200, data: [] })
})

test('creates a chat from its first query', async () => {
  const { status, data } = await call('', 'POST', { text: ' First line\nsecond ', modelId: 'model-a' })
  assert.equal(status, 201)
  assert.equal(data.title, 'First line')
  assert.deepEqual(data.messages.map((m) => [m.role, m.text]), [['user', 'First line\nsecond']])
  assert.deepEqual((await call(`/${data.id}`)).data, { ...data, replying: false })
})

test('gives each chat a random code, also one saved before codes existed', async () => {
  const ids = (await Promise.all(['One', 'Two', 'Three'].map((text) => start(text)))).map((c) => c.id)
  assert.equal(new Set(ids).size, 3)
  for (const id of ids) assert.match(id, /^[A-Za-z0-9]{22}$/)

  const old = await Chat.collection.insertOne({ title: 'Old', modelId: 'model-a', lastMessageAt: new Date() })
  await addMissingCodes()
  const saved = await Chat.findById(old.insertedId).lean()
  assert.match(saved.code, /^[A-Za-z0-9]{22}$/)
  assert.equal((await call(`/${saved.code}`)).data.title, 'Old')
  await addMissingCodes()
  assert.equal((await Chat.findById(old.insertedId).lean()).code, saved.code)
  assert.equal((await call(`/${old.insertedId}`)).status, 404)
})

test('streams a reply and saves it in the responses collection', async () => {
  const { id, messages } = await start('Hi')
  const { events } = await reply(id, messages[0].id)
  assert.deepEqual(events.slice(0, 3), [{ state: 'thinking' }, { text: 'Hel' }, { text: 'lo ✓' }])
  assert.equal(events[3].done.text, 'Hello ✓')
  assert.equal(events[3].cut, false)
  assert.equal(events[3].done.stats, undefined)

  const saved = (await call(`/${id}`)).data.messages
  assert.deepEqual(saved.map((m) => [m.role, m.text]), [['user', 'Hi'], ['assistant', 'Hello ✓']])
  const names = (await mongoose.connection.listCollections()).map((c) => c.name).sort()
  assert.deepEqual(names, ['chats', 'queries', 'responses'])
  const stored = await Response.findOne().lean()
  assert.equal(String(stored.query), messages[0].id)
  assert.equal(stored.modelId, 'model-a')
})

test('gives the model the conversation and the context limit', async () => {
  const { id, messages } = await start('One')
  await reply(id, messages[0].id)
  await call(`/${id}`, 'PATCH', { modelId: 'model-b' })
  const { data } = await call(`/${id}/queries`, 'POST', { text: 'Two' })
  await reply(id, data.id)
  assert.equal(asked.model, 'model-b')
  assert.deepEqual(asked.messages.slice(1).map((m) => m.content), ['One', 'Hello ✓', 'Two'])
  assert.deepEqual(asked.options, { num_ctx: 4096, num_predict: 1024 })
  assert.deepEqual((await call(`/${id}`)).data.messages.map((m) => m.text), ['One', 'Hello ✓', 'Two', 'Hello ✓'])
})

test('loads the model first when it is not in memory', async () => {
  loaded = []
  const { id, messages } = await start('Hi')
  const { events } = await reply(id, messages[0].id)
  assert.deepEqual(events.slice(0, 2), [{ state: 'loading' }, { state: 'thinking' }])
  assert.deepEqual(calls, ['/api/ps', '/api/generate', '/api/chat'])
  assert.deepEqual(kept, [-1, -1], 'it stays in memory after loading and after replying')

  calls = []
  const cloud = await start('Hi', 'big:120b-cloud')
  await reply(cloud.id, cloud.messages[0].id)
  assert.deepEqual(calls, ['/api/chat'])
})

test('saves the speed Ollama measured', async () => {
  answer = (res) =>
    res.end(
      line({ message: { content: 'Fast' } }) +
        line({ done: true, done_reason: 'stop', prompt_eval_count: 30, eval_count: 50, eval_duration: 2e9 }),
    )
  const { id, messages } = await start('Hi')
  const { done } = (await reply(id, messages[0].id)).events.at(-1)
  assert.deepEqual(done.stats, { promptTokens: 30, replyTokens: 50, tokensPerSecond: 25 })
  assert.deepEqual((await call(`/${id}`)).data.messages[1].stats, done.stats)
})

test('writes the latest reply again and replaces it only when finished', async () => {
  const { id, messages } = await start('One')
  await reply(id, messages[0].id)
  answer = (res) => res.writeHead(500).end(line({ error: 'busy' }))
  assert.match((await reply(id, messages[0].id, { regenerate: true })).events.at(-1).error, /busy/)
  assert.equal((await call(`/${id}`)).data.messages[1].text, 'Hello ✓')

  answer = (res) => res.end(line({ message: { content: 'Better' } }) + line({ done: true }))
  await reply(id, messages[0].id, { regenerate: true })
  assert.deepEqual(asked.messages.slice(1).map((m) => m.content), ['One'])
  assert.deepEqual((await call(`/${id}`)).data.messages.map((m) => m.text), ['One', 'Better'])
  assert.equal(await Response.countDocuments(), 1)

  await call(`/${id}/queries`, 'POST', { text: 'Two' })
  assert.equal((await reply(id, messages[0].id, { regenerate: true })).status, 409)
})

test('says when a reply is being written, and writes it only once', async () => {
  let finish
  const asking = new Promise((resolve) => {
    answer = (res) => {
      finish = () => res.end(line({ message: { content: 'Done' } }) + line({ done: true }))
      resolve()
    }
  })
  const { id, messages } = await start('Hi')
  const pending = reply(id, messages[0].id)
  await asking
  assert.equal((await call(`/${id}`)).data.replying, true)
  assert.equal((await reply(id, messages[0].id)).status, 409)
  finish()
  await pending
  assert.equal((await call(`/${id}`)).data.replying, false)
})

test('reports real readings and manages models', async () => {
  const get = async (path, method, body) => {
    const response = await fetch(api + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    return { status: response.status, text: await response.text() }
  }
  const system = async () => JSON.parse((await get('/system')).text)
  loaded = ['model-a']
  const reading = await system()
  assert.equal(reading.ollama, true)
  assert.deepEqual(reading.loaded, [{ id: 'model-a', ram: 200, vram: 100 }])
  assert.ok(reading.cpu >= 0 && reading.cpu <= 1)
  assert.ok(reading.memory.used > 0 && reading.memory.used < reading.memory.total)

  await get('/models/load', 'POST', { modelId: 'model-b' })
  await get('/models/unload', 'POST', { modelId: 'model-a' })
  assert.deepEqual((await system()).loaded.map((m) => m.id), ['model-b'])
  assert.equal((await get('/models/load', 'POST', {})).status, 400)
  const events = (await get('/models/pull', 'POST', { modelId: 'model-c' })).text.trim().split('\n')
  assert.deepEqual(JSON.parse(events[0]), { status: 'pulling', completed: 5, total: 10 })
  assert.ok(JSON.parse(events.at(-1)).done)

  const url = process.env.OLLAMA_URL
  process.env.OLLAMA_URL = 'http://127.0.0.1:1'
  assert.deepEqual([(await system()).ollama, (await system()).loaded], [false, []])
  assert.equal((await get('/models/load', 'POST', { modelId: 'a' })).status, 502)
  process.env.OLLAMA_URL = url
})

test('says when a reply hit the length limit', async () => {
  answer = (res) => res.end(line({ message: { content: 'Long' } }) + line({ done: true, done_reason: 'length' }))
  const { id, messages } = await start('Hi')
  assert.equal((await reply(id, messages[0].id)).events.at(-1).cut, true)
})

test('explains Ollama failures and lets the query be retried', async () => {
  const { id, messages } = await start('Hi')
  const works = answer
  const failures = [
    [(res) => res.writeHead(404).end(line({ error: 'model not found' })), /model not found/],
    [(res) => { res.write(line({ message: { content: 'Half' } })); setTimeout(() => res.destroy(), 20) }, /stopped before/],
    [(res) => res.end(line({ done: true, done_reason: 'stop' })), /empty reply/],
  ]
  for (const [failure, expected] of failures) {
    answer = failure
    assert.match((await reply(id, messages[0].id)).events.at(-1).error, expected)
  }
  const url = process.env.OLLAMA_URL
  process.env.OLLAMA_URL = 'http://127.0.0.1:1'
  assert.match((await reply(id, messages[0].id)).events.at(-1).error, /Can’t reach Ollama/)
  process.env.OLLAMA_URL = url

  assert.equal(await Response.countDocuments(), 0)
  answer = works
  assert.equal((await reply(id, messages[0].id)).events.at(-1).done.text, 'Hello ✓')
  assert.equal((await reply(id, messages[0].id)).status, 409)
})

test('lists newest activity first, and a model change does not reorder', async () => {
  const first = await start('First')
  await start('Second')
  await call(`/${first.id}`, 'PATCH', { modelId: 'model-b' })
  assert.deepEqual((await call('')).data.map((c) => c.title), ['Second', 'First'])
  await call(`/${first.id}/queries`, 'POST', { text: 'Again' })
  const { data } = await call('')
  assert.deepEqual(data.map((c) => [c.title, c.modelId]), [['First', 'model-b'], ['Second', 'model-a']])
  assert.equal(data[0].messages, undefined)
})

test('renames and pins a chat without counting it as activity', async () => {
  const { id, pinned, lastMessageAt } = await start('First')
  assert.equal(pinned, false)

  const renamed = await call(`/${id}`, 'PATCH', { title: '  Trip to Goa ' })
  assert.equal(renamed.status, 200)
  assert.equal(renamed.data.title, 'Trip to Goa')
  assert.equal((await call(`/${id}`, 'PATCH', { pinned: true })).data.pinned, true)

  const [saved] = (await call('')).data
  assert.deepEqual(saved, { id, title: 'Trip to Goa', modelId: 'model-a', pinned: true, lastMessageAt })
  assert.equal((await call(`/${id}`, 'PATCH', { pinned: false })).data.pinned, false)
  assert.equal((await call(`/${id}`, 'PATCH', { title: 'x'.repeat(500) })).data.title.length, 120)
})

test('deletes one chat with its messages and leaves the others', async () => {
  const first = await start('First')
  await reply(first.id, first.messages[0].id)
  const second = await start('Second')
  await reply(second.id, second.messages[0].id)

  assert.deepEqual(await call(`/${first.id}`, 'DELETE'), { status: 200, data: { deleted: 1 } })
  assert.deepEqual((await call('')).data.map((c) => c.id), [second.id])
  assert.equal((await call(`/${first.id}`)).status, 404)
  assert.equal((await call(`/${first.id}`, 'DELETE')).status, 404)
  assert.equal((await call(`/${second.id}`)).data.messages.length, 2)
  assert.equal(await Query.countDocuments(), 1)
  assert.equal(await Response.countDocuments(), 1)
})

test('stops the reply of a chat that is deleted', async () => {
  let stopped
  const modelStopped = new Promise((resolve) => (stopped = resolve))
  const writing = new Promise((resolve) => {
    answer = (res) => {
      res.once('close', stopped)
      res.write(line({ message: { content: 'Half' } }))
      resolve()
    }
  })
  const { id, messages } = await start('Hi')
  const pending = reply(id, messages[0].id)
  await writing
  await call(`/${id}`, 'DELETE')
  assert.ok((await pending).events.at(-1).error)
  await modelStopped
  assert.equal(await Response.countDocuments(), 0)
})

test('deletes every chat with its messages', async () => {
  const { id, messages } = await start('First')
  await reply(id, messages[0].id)
  await start('Second')
  assert.deepEqual(await call('', 'DELETE'), { status: 200, data: { deleted: 2 } })
  assert.deepEqual((await call('')).data, [])
  assert.equal(await Query.countDocuments(), 0)
  assert.equal(await Response.countDocuments(), 0)
  assert.equal((await call(`/${id}`)).status, 404)
})

test('stops a reply in progress when chats are deleted', async () => {
  let stopped
  const modelStopped = new Promise((resolve) => (stopped = resolve))
  const writing = new Promise((resolve) => {
    answer = (res) => {
      res.once('close', stopped)
      res.write(line({ message: { content: 'Half' } }))
      resolve()
    }
  })
  const { id, messages } = await start('Hi')
  const pending = reply(id, messages[0].id)
  await writing
  await call('', 'DELETE')
  assert.ok((await pending).events.at(-1).error)
  await modelStopped
  assert.equal(await Response.countDocuments(), 0)
})

test('stops a reply when asked, and keeps what was written', async () => {
  // Answers with `text`, if any, and then hangs until the connection is cut.
  const hang = (text) => {
    let cut
    const stopped = new Promise((resolve) => (cut = resolve))
    const asking = new Promise((resolve) => {
      answer = (res) => {
        res.once('close', cut)
        if (text) res.write(line({ message: { content: text } }))
        resolve()
      }
    })
    return { asking, stopped }
  }
  const stopWhileWriting = async (chatId, queryId, text, body) => {
    const { asking, stopped } = hang(text)
    const pending = reply(chatId, queryId, body)
    await asking
    await new Promise((resolve) => setTimeout(resolve, 30)) // for the text to get through
    assert.equal((await call(`/${chatId}/queries/${queryId}/stop`, 'POST')).status, 200)
    await stopped
    return (await pending).events.at(-1)
  }
  const { id, messages } = await start('Hi')
  const texts = async () => (await call(`/${id}`)).data.messages.map((m) => m.text)

  assert.deepEqual(await stopWhileWriting(id, messages[0].id, ''), { stopped: true })
  assert.deepEqual(await texts(), ['Hi'])

  const { done } = await stopWhileWriting(id, messages[0].id, 'Half a')
  assert.equal(done.text, 'Half a')
  assert.deepEqual(await texts(), ['Hi', 'Half a'])
  assert.equal((await call(`/${id}`)).data.replying, false)

  // Stopped before anything new was written, so the old reply stays.
  assert.deepEqual(await stopWhileWriting(id, messages[0].id, '', { regenerate: true }), { stopped: true })
  assert.deepEqual(await texts(), ['Hi', 'Half a'])

  // Nothing is being written: harmless.
  assert.equal((await call(`/${id}/queries/${messages[0].id}/stop`, 'POST')).status, 200)
})

test('rejects bad input without saving anything', async () => {
  const { id } = await start('Hello')
  const bad = [
    ['', 'POST', { modelId: 'model-a', text: '   ' }],
    ['', 'POST', { modelId: { $gt: '' }, text: 'x' }],
    ['', 'POST', undefined],
    [`/${id}/queries`, 'POST', { text: { $set: 1 } }],
    [`/${id}`, 'PATCH', undefined],
    [`/${id}`, 'PATCH', {}],
    [`/${id}`, 'PATCH', { title: '  ' }],
    [`/${id}`, 'PATCH', { title: { $set: 1 } }],
    [`/${id}`, 'PATCH', { pinned: 'yes' }],
    [`/${id}`, 'PATCH', { title: 'Changed', pinned: 1 }],
  ]
  for (const args of bad) assert.equal((await call(...args)).status, 400, JSON.stringify(args))
  const tooLong = await call('', 'POST', { modelId: 'a', text: '7'.repeat(10_000) })
  assert.equal(tooLong.status, 413)
  assert.match(tooLong.data.error, /too long/)
  assert.equal((await call('', 'POST', { modelId: 'a', text: 'x'.repeat(1_100_000) })).status, 413)
  assert.equal(await Query.countDocuments(), 1)
  assert.equal((await call(`/${id}`)).data.title, 'Hello')
})

test('reports missing chats and queries', async () => {
  const missing = '64b000000000000000000000'
  assert.equal((await call('/not-an-id')).status, 404)
  assert.equal((await call(`/${missing}`)).status, 404)
  assert.equal((await call(`/${missing}/queries`, 'POST', { text: 'x' })).status, 404)
  assert.equal(await Query.countDocuments(), 0)
  const { id } = await start('Hello')
  assert.equal((await reply(id, missing)).status, 404)
})
