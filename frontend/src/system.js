import { useEffect, useState } from 'react'
import { getSystem } from './api.js'

const OFTEN = 2000
const SELDOM = 12_000
const KEEP = 120_000 // two minutes of readings for the graphs

/**
 * Readings from the backend: { system, history }. `often` is for while someone is
 * looking; a change of `trigger` asks again right away.
 */
export function useSystem(often, trigger) {
  const [state, setState] = useState({ system: null, history: [] })

  useEffect(() => {
    let ignore = false
    let timer
    const read = async () => {
      clearTimeout(timer)
      if (document.hidden) return // resumes on visibilitychange
      const system = await getSystem().catch(() => null)
      if (ignore) return
      setState(({ history }) => {
        if (!system) return { system: null, history }
        const at = Date.now()
        const recent = history.filter((reading) => at - reading.at < KEEP)
        return {
          system,
          history: [...recent, { at, cpu: system.cpu, memory: system.memory.used / system.memory.total }],
        }
      })
      timer = setTimeout(read, often ? OFTEN : SELDOM)
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => {
      ignore = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [often, trigger])

  return state
}

/** Models with this ending run on Ollama's servers, not on this computer. */
export const isCloud = (modelId) => /[-:]cloud$/.test(modelId ?? '')

/** Where the chosen model runs, in one line. */
export const describeStatus = (modelId, system) => {
  if (isCloud(modelId)) return 'This model runs on Ollama’s servers, not on your computer'
  if (system && !system.ollama) return 'Ollama isn’t running. Start it to chat'
  return modelId ? `${modelId} runs on this computer` : 'Models run on this computer'
}

export const formatBytes = (bytes) => {
  const gigabytes = bytes / 2 ** 30
  return gigabytes >= 1 || bytes === 0
    ? `${gigabytes.toFixed(bytes === 0 ? 0 : 1)} GB`
    : `${Math.round(bytes / 2 ** 20)} MB`
}
