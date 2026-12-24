import { useEffect, useRef } from 'react'

const DELAY = 350
const GAP = 8

/**
 * One tooltip for the whole app. Any element with `data-tip` gets it; add
 * `data-tip-side="right"` to place it beside the element. Labels for screen
 * readers come from aria-label, so this is only visual.
 */
export default function Tooltip() {
  const ref = useRef(null)

  useEffect(() => {
    const tip = ref.current
    let timer
    let owner = null

    const hide = () => {
      clearTimeout(timer)
      owner = null
      if (tip.matches(':popover-open')) tip.hidePopover()
    }
    const show = () => {
      if (!owner?.isConnected || !owner.dataset.tip) return
      tip.textContent = owner.dataset.tip
      tip.showPopover() // the top layer, so also above dialogs
      const at = owner.getBoundingClientRect()
      const { offsetWidth: width, offsetHeight: height } = tip
      let x = at.left + at.width / 2 - width / 2
      let y = at.top - height - GAP
      if (owner.dataset.tipSide === 'right') {
        x = at.right + GAP + 4
        y = at.top + at.height / 2 - height / 2
      } else if (y < GAP) y = at.bottom + GAP
      tip.style.left = `${Math.max(GAP, Math.min(x, window.innerWidth - width - GAP))}px`
      tip.style.top = `${y}px`
    }
    const enter = (event) => {
      const next = event.target.closest?.('[data-tip]')
      if (next === owner) return
      hide()
      if (!next || event.pointerType === 'touch') return
      if (event.type === 'focusin' && !next.matches(':focus-visible')) return
      owner = next
      timer = setTimeout(show, DELAY)
    }

    const events = [['pointerover', enter], ['focusin', enter], ['focusout', hide], ['pointerdown', hide], ['keydown', hide]]
    for (const [type, listener] of events) document.addEventListener(type, listener)
    return () => {
      clearTimeout(timer)
      for (const [type, listener] of events) document.removeEventListener(type, listener)
    }
  }, [])

  return <div ref={ref} className="tooltip" popover="manual" aria-hidden="true" />
}
