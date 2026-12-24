import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseModels } from '../src/ollama.js'

test('reads the table printed by ollama list', () => {
  const output = [
    'NAME                       ID              SIZE      MODIFIED',
    'qwen3:1.7b                 8f68893c685c    1.4 GB    About an hour ago',
    'hf.co/someone/Model:Q4     0123456789ab    934 MB    3 days ago',
    'gpt-oss:120b-cloud         abcdef012345    -         2 weeks ago',
    '',
  ].join('\r\n')
  assert.deepEqual(parseModels(output), [
    { id: 'qwen3:1.7b', name: 'qwen3:1.7b' },
    { id: 'hf.co/someone/Model:Q4', name: 'hf.co/someone/Model:Q4' },
    { id: 'gpt-oss:120b-cloud', name: 'gpt-oss:120b-cloud' },
  ])
})

test('returns nothing when no models are installed', () => {
  assert.deepEqual(parseModels('NAME    ID    SIZE    MODIFIED\n'), [])
})
