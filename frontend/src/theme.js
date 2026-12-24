import { useEffect, useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { readText, write } from './storage.js'

// public/theme.js reads the same key to set the theme before first paint.
const STORAGE_KEY = 'localbot-theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

/** Applies a change while the new look opens out in a circle from `origin`. */
const revealFrom = (origin, apply) => {
  if (!document.startViewTransition) return apply()
  const { left, top, width, height } = origin.getBoundingClientRect()
  const x = left + width / 2
  const y = top + height / 2
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const { style } = document.documentElement
  // With reduced motion, the new look only fades in. See base.css.
  style.setProperty('--reveal-x', `${x}px`)
  style.setProperty('--reveal-y', `${y}px`)
  style.setProperty('--reveal-reach', `${reach}px`)
  document.startViewTransition(() => flushSync(apply))
}

/** `choice` is 'light', 'dark' or 'system'; `theme` is what that comes down to. */
export function useTheme() {
  const [choice, setChoice] = useState(() => readText(STORAGE_KEY) ?? 'system')
  const [system, setSystem] = useState(() => (systemDark.matches ? 'dark' : 'light'))
  const theme = choice === 'system' ? system : choice

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const onChange = () => setSystem(systemDark.matches ? 'dark' : 'light')
    systemDark.addEventListener('change', onChange)
    return () => systemDark.removeEventListener('change', onChange)
  }, [])

  const choose = (next, origin) => {
    write(STORAGE_KEY, next === 'system' ? null : next)
    const looksTheSame = (next === 'system' ? system : next) === theme
    if (looksTheSame) setChoice(next)
    else revealFrom(origin, () => setChoice(next))
  }

  return { theme, choice, choose }
}
