import { useEffect, useLayoutEffect, useState } from 'react'
import { readJson, write } from './storage.js'

const STORAGE_KEY = 'localbot-appearance'

const DEFAULTS = {
  intensity: 70, // 0 to 100; 0 leaves only a still gradient
  speed: 50, // 0 to 100; 0 stands still
  effects: true, // blur, ripples and reactions to the model
}

const readSaved = () => {
  const saved = { ...DEFAULTS, ...readJson(STORAGE_KEY) }
  // Saved when there was still a Low power setting: start once with the effects on.
  if ('lowPower' in saved) saved.effects = true
  return { intensity: saved.intensity, speed: saved.speed, effects: saved.effects }
}

/** How rich the background and the glass are. */
export function useAppearance() {
  const [appearance, setAppearance] = useState(readSaved)
  const plain = !appearance.effects

  useLayoutEffect(() => {
    document.documentElement.dataset.glass = plain ? 'plain' : 'full'
  }, [plain])

  useEffect(() => write(STORAGE_KEY, appearance), [appearance])

  const update = (change) => setAppearance((current) => ({ ...current, ...change }))
  return [appearance, update]
}
