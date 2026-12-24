import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { createApp } from '../src/app.js'

let folder, server

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'localbot-'))
  await mkdir(join(folder, 'assets'))
  await writeFile(join(folder, 'index.html'), '<title>LocalLama</title>')
  await writeFile(join(folder, 'assets', 'app-1.js'), 'export {}')
  server = createApp(folder).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
})

after(async () => {
  server.close()
  await rm(folder, { recursive: true })
})

const get = (path, host = 'localhost') =>
  new Promise((resolve, reject) => {
    const { port } = server.address()
    request({ port, path, host: '127.0.0.1', headers: { host: `${host}:${port}` } }, async (res) => {
      let body = ''
      for await (const chunk of res) body += chunk
      resolve({ status: res.statusCode, headers: res.headers, body })
    }).on('error', reject).end()
  })

test('serves the built app, also at the address of a chat', async () => {
  for (const path of ['/', '/chats/zUBK6NRuk2okAZom4AHaH8']) {
    const { status, headers, body } = await get(path)
    assert.equal(status, 200, path)
    assert.match(body, /LocalLama/)
    assert.match(headers['content-security-policy'], /default-src 'self'/)
  }
  assert.match((await get('/assets/app-1.js')).headers['cache-control'], /immutable/)
  assert.equal((await get('/assets/gone.js')).status, 404)
  assert.deepEqual(JSON.parse((await get('/api/nothing')).body), { error: 'Not found.' })
})

test('answers only at the address of this computer', async () => {
  assert.equal((await get('/', '127.0.0.1')).status, 200)
  assert.equal((await get('/', 'evil.example')).status, 403)
  assert.equal((await get('/api/system', 'evil.example')).status, 403)
})
