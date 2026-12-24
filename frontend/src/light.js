import { reducedMotion } from './motion.js'

const FOLLOW = 0.2 // share of the remaining distance covered per frame
const REACH = 260 // px from a panel at which its highlight is gone

// One light for the whole app. Every glass panel shows the part that falls on it.
const panels = new Set()
const at = { x: 0, y: 0 }
const goal = { x: 0, y: 0 }
let frame = 0
let seen = false

const shine = () => {
  at.x += (goal.x - at.x) * FOLLOW
  at.y += (goal.y - at.y) * FOLLOW
  // Read every position first, then write, so the page is laid out only once.
  const places = [...panels].map((panel) => [panel, panel.getBoundingClientRect()])
  for (const [{ style }, { left, top, right, bottom }] of places) {
    const far = Math.hypot(Math.max(left - at.x, 0, at.x - right), Math.max(top - at.y, 0, at.y - bottom))
    style.setProperty('--near', seen ? Math.max(0, 1 - far / REACH).toFixed(3) : 0)
    if (far > REACH) continue
    style.setProperty('--light-x', `${(at.x - left).toFixed(1)}px`)
    style.setProperty('--light-y', `${(at.y - top).toFixed(1)}px`)
  }
  const moving = Math.hypot(goal.x - at.x, goal.y - at.y) > 0.3
  frame = moving ? requestAnimationFrame(shine) : 0
}

const onPointerMove = (event) => {
  if (event.pointerType === 'touch' || reducedMotion.matches) return
  goal.x = event.clientX
  goal.y = event.clientY
  if (!seen) Object.assign(at, goal)
  seen = true
  frame ||= requestAnimationFrame(shine)
}

const onLeave = () => {
  seen = false
  frame ||= requestAnimationFrame(shine)
}

/** A ref callback for the highlight of a glass panel. */
export const catchLight = (panel) => {
  if (panels.size === 0) {
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
  }
  panels.add(panel)
  return () => {
    panels.delete(panel)
    if (panels.size > 0) return
    window.removeEventListener('pointermove', onPointerMove)
    document.documentElement.removeEventListener('pointerleave', onLeave)
  }
}
