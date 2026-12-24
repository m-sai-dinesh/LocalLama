// Live readings for the system monitor. Everything here is measured: when a value
// isn't available it is null, never a guess.
import { cpus, freemem, totalmem } from 'node:os'
import { CONTEXT_TOKENS } from './context.js'
import { listLoaded } from './ollama.js'

const readTimes = () =>
  cpus().reduce(
    (sum, { times }) => ({
      idle: sum.idle + times.idle,
      total: sum.total + Object.values(times).reduce((a, b) => a + b, 0),
    }),
    { idle: 0, total: 0 },
  )

let last = readTimes()

/** The share of the CPU in use since the previous reading, from 0 to 1. */
const readCpu = () => {
  const now = readTimes()
  const total = now.total - last.total
  const idle = now.idle - last.idle
  last = now
  return total > 0 ? 1 - idle / total : null
}

export async function getSystem() {
  // Without an answer from Ollama, nothing is known about its models.
  const loaded = await listLoaded().catch(() => null)
  return {
    ollama: loaded !== null,
    loaded: loaded ?? [],
    cpu: readCpu(),
    memory: { used: totalmem() - freemem(), total: totalmem() },
    contextTokens: CONTEXT_TOKENS,
  }
}
