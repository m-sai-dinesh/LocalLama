import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import { CONTROL, reducedMotion } from '../motion.js'

// The edge in front leaves on the control spring. The one behind follows on a
// softer spring, which stretches the pill on its way.
const TRAILING = { type: 'spring', stiffness: 210, damping: 27 }

const offsetWithin = (element, parent) => {
  let x = 0
  let y = 0
  for (let el = element; el && el !== parent; el = el.offsetParent) {
    x += el.offsetLeft
    y += el.offsetTop
  }
  return { x, y }
}

/**
 * One highlight that slides to whichever element inside its parent matches
 * `target`. The parent needs a position. A list that scrolls within the parent
 * is marked with `data-scroller`.
 */
export default function GlidingPill({ target, className = '', children }) {
  const ref = useRef(null)
  const goalRef = useRef(null)
  const moveRef = useRef(null)
  const left = useMotionValue(0)
  const right = useMotionValue(0)
  const top = useMotionValue(0)
  const bottom = useMotionValue(0)
  const opacity = useMotionValue(0)
  const width = useTransform(() => Math.max(0, right.get() - left.get()))
  const height = useTransform(() => Math.max(0, bottom.get() - top.get()))

  const move = (jump) => {
    const parent = ref.current.parentElement
    const element = parent.querySelector(target)
    if (!element) {
      goalRef.current = null
      opacity.set(0)
      return
    }
    const { offsetWidth: w, offsetHeight: h } = element
    const { x, y: inside } = offsetWithin(element, parent)
    const scroller = element.closest('[data-scroller]')
    const y = inside - (scroller && scroller !== parent ? scroller.scrollTop : 0)
    // Fade where the item has scrolled out of its list.
    let shown = 1
    if (scroller && scroller !== parent) {
      const from = offsetWithin(scroller, parent).y
      const visible = Math.min(y + h, from + scroller.clientHeight) - Math.max(y, from)
      shown = Math.max(0, Math.min(1, visible / h))
    }
    opacity.set(shown)

    const goal = [x, x + w, y, y + h]
    const before = goalRef.current
    if (before && goal.every((value, i) => value === before[i])) return
    goalRef.current = goal
    const edges = [left, right, top, bottom]
    if (jump || !before || reducedMotion.matches) {
      edges.forEach((edge, i) => edge.jump(goal[i]))
      return
    }
    const forward = [goal[0] > before[0], goal[2] > before[2]]
    edges.forEach((edge, i) => {
      const isFar = i % 2 === 1 // right or bottom
      animate(edge, goal[i], forward[i >> 1] === isFar ? CONTROL : TRAILING)
    })
  }

  // Look after every render: the active item, or its place, may have changed.
  useLayoutEffect(() => {
    moveRef.current = move
    move(false)
  })

  // A layout effect, so that it stops listening before the pill is taken away.
  useLayoutEffect(() => {
    const parent = ref.current.parentElement
    const jump = () => moveRef.current(true)
    const observer = new ResizeObserver(jump)
    observer.observe(parent)
    parent.addEventListener('scroll', jump, true)
    return () => {
      observer.disconnect()
      parent.removeEventListener('scroll', jump, true)
    }
  }, [])

  return (
    <motion.span
      ref={ref}
      className={`gliding-pill ${className}`}
      aria-hidden="true"
      style={{ x: left, y: top, width, height, opacity }}
    >
      {children}
    </motion.span>
  )
}
