import { animate, motion, useMotionValue } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import { PANEL, reducedMotion } from '../motion.js'

/** Follows the height of its content on a spring, from wherever it is. */
export default function FluidHeight({ className = '', children }) {
  const ref = useRef(null)
  const height = useMotionValue('auto')

  useLayoutEffect(() => {
    const content = ref.current
    let animation
    let before = 0
    const observer = new ResizeObserver(() => {
      const next = content.offsetHeight
      // It starts at full height, also each time a closed dialog is opened again.
      if (!before || !next || reducedMotion.matches) {
        animation?.stop()
        height.jump(next || 'auto')
      } else if (next !== before) animation = animate(height, next, PANEL)
      before = next
    })
    observer.observe(content)
    return () => {
      observer.disconnect()
      animation?.stop()
    }
  }, [height])

  return (
    <motion.div className={`fluid ${className}`} style={{ height }}>
      <div ref={ref}>{children}</div>
    </motion.div>
  )
}
