import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildContext, estimateTokens, fitsContext, fittingLength, PROMPT_TOKENS } from '../src/context.js'

const turn = (n, length = 0) => ({
  query: { text: `question ${n}` },
  response: { text: `answer ${n}`.padEnd(length, ' word') },
})
const contents = (messages) => messages.slice(1).map((m) => m.content.replace(/( w?o?r?d?)+$/, ''))

test('sends a short chat whole, in order, after the instructions', () => {
  const messages = buildContext([turn(1), { query: { text: 'question 2' } }])
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user', 'assistant', 'user'])
  assert.deepEqual(contents(messages), ['question 1', 'answer 1', 'question 2'])
})

test('never exceeds the limit, and moves the cut only now and then', () => {
  const turns = Array.from({ length: 60 }, (_, i) => turn(i, 1000))
  const starts = turns.map((_, i) => {
    const { query } = turns[i]
    const messages = buildContext([...turns.slice(0, i), { query }])
    const used = messages.slice(1).reduce((sum, m) => sum + estimateTokens(m.content), 0)
    assert.ok(used <= PROMPT_TOKENS, `${used} of ${PROMPT_TOKENS}`)
    assert.equal(messages[1].role, 'user')
    assert.equal(messages.at(-1).content, query.text)
    if (i > 0) assert.equal(contents(messages).at(-2), `answer ${i - 1}`)
    return messages[1].content
  })
  const cuts = new Set(starts).size - 1
  assert.ok(cuts > 0 && cuts <= 12, `the cut moved ${cuts} times in 60 messages`)
})

test('keeps the newest message even after one huge reply', () => {
  const messages = buildContext([turn(1, 40_000), { query: { text: 'latest' } }])
  assert.deepEqual(contents(messages), ['latest'])
})

test('knows how long one message may be', () => {
  for (const text of ['word ', 'x = 1; ', 'नदी ']) {
    const long = text.repeat(20_000)
    assert.ok(!fitsContext(long))
    assert.ok(fitsContext(long.slice(0, fittingLength(long))), text)
  }
})

test('leaves out turns that repeat an earlier reply, so the model does not get stuck', () => {
  const said = (question, answer) => ({ query: { text: question }, response: { text: answer } })
  const greeting = 'Hello! How can I assist you today?'
  const ask = (...turns) => buildContext([...turns, { query: { text: 'write paragraph' } }]).slice(1).map((m) => m.content)

  assert.deepEqual(ask(said('hi', greeting), said('yo', `${greeting} 😊`), said('write paragraph', greeting)), [
    'hi', greeting, 'write paragraph',
  ])
  assert.equal(ask(said('Is 7 prime?', 'Yes.'), said('Is 11 prime?', 'Yes.')).length, 5)
  const code = 'let x = 1\n'.repeat(40)
  assert.ok(ask(said('hi', greeting), said(code, greeting)).includes(code))
})
