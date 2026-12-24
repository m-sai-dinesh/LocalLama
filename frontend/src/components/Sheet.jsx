import { animate, motion, useIsPresent, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PANEL, reducedMotion } from '../motion.js'

const LANDED = 320 // ms after which the sheet is all but in place
const RADIUS_FROM = 12
const RADIUS_TO = 20
const fillsScreen = window.matchMedia('(max-width: 820px)') // then it has square corners

/**
 * The surface a conversation lies on. It grows out of the element that opened it,
 * while the title travels from there to the top of the sheet. Only transforms and
 * opacity move, so it stays smooth while the messages are being laid out.
 */
export default function Sheet({ origin, title, children }) {
  const present = useIsPresent()
  const rootRef = useRef(null)
  const titleRef = useRef(null)
  const originRef = useRef(origin)
  // Laying out a long chat takes several frames, so it waits until nothing moves.
  const [landed, setLanded] = useState(!origin || reducedMotion.matches)

  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const scaleX = useMotionValue(1)
  const scaleY = useMotionValue(1)
  const radius = useMotionValue(fillsScreen.matches ? 0 : RADIUS_TO)
  // Scaling would squash the corners, so they are drawn larger by as much.
  const borderRadius = useTransform(
    () => `${radius.get() / Math.max(scaleX.get(), 0.01)}px / ${radius.get() / Math.max(scaleY.get(), 0.01)}px`,
  )
  const titleX = useMotionValue(0)
  const titleY = useMotionValue(0)
  const contentOpacity = useMotionValue(0)
  const contentY = useMotionValue(0)
  const surfaceOpacity = useMotionValue(0)

  useEffect(() => {
    if (landed) return
    const timer = setTimeout(() => setLanded(true), LANDED)
    return () => clearTimeout(timer)
  }, [landed])

  useLayoutEffect(() => {
    if (!landed) return
    const fade = animate(contentOpacity, 1, { duration: 0.2 })
    const rise = animate(contentY, 0, PANEL)
    return () => {
      fade.stop()
      rise.stop()
    }
  }, [landed, contentOpacity, contentY])

  useLayoutEffect(() => {
    const from = originRef.current
    const running = []
    const run = (value, start, end, options = PANEL) => {
      value.jump(start)
      running.push(animate(value, end, options))
    }
    if (reducedMotion.matches || !from?.box.width) {
      run(surfaceOpacity, 0, 1, { duration: 0.2 })
    } else {
      const to = rootRef.current.getBoundingClientRect()
      const { box } = from
      run(x, box.left - to.left, 0)
      run(y, box.top - to.top, 0)
      run(scaleX, box.width / to.width, 1)
      run(scaleY, box.height / to.height, 1)
      run(radius, RADIUS_FROM, fillsScreen.matches ? 0 : RADIUS_TO)
      run(surfaceOpacity, 0.35, 1, { duration: 0.16 })
      contentY.jump(12)
      if (from.title && titleRef.current) {
        const rest = titleRef.current.getBoundingClientRect()
        run(titleX, from.title.left - rest.left, 0)
        run(titleY, from.title.top - rest.top, 0)
      }
    }
    return () => running.forEach((animation) => animation.stop())
  }, [x, y, scaleX, scaleY, radius, titleX, titleY, contentY, surfaceOpacity])

  return (
    <motion.section
      ref={rootRef}
      className="sheet"
      data-leaving={!present}
      inert={!present}
      exit={reducedMotion.matches ? { opacity: 0 } : { opacity: 0, scale: 0.95, filter: 'blur(8px)' }}
      transition={{ ...PANEL, opacity: { duration: 0.22 } }}
    >
      <motion.div
        className="sheet-surface"
        style={{ x, y, scaleX, scaleY, borderRadius, opacity: surfaceOpacity }}
      />
      <motion.div className="sheet-content" style={{ opacity: contentOpacity, y: contentY }}>
        {landed && children}
      </motion.div>
      <motion.h1 className="sheet-title" style={{ x: titleX, y: titleY }}>
        <span ref={titleRef}>{title}</span>
      </motion.h1>
    </motion.section>
  )
}

/** Stands in for the messages while they load. */
export function SheetLoading() {
  return (
    <div className="messages sheet-loading" role="status" aria-label="Loading chat">
      <i />
      <i />
      <i />
      <i />
    </div>
  )
}
