import { X } from 'lucide-react'
import { useId, useRef } from 'react'
import FluidHeight from './FluidHeight.jsx'
import { Light } from './Glass.jsx'
import Lens from './Lens.jsx'

const CLOSE_DISTANCE = 120 // px
const CLOSE_SPEED = 0.5 // px per ms

/** Lets the dialog be pulled down by its header and flicked away. */
function useDrag(ref) {
  const drag = useRef(null)

  const onPointerDown = (event) => {
    if (event.button !== 0 || event.target.closest('button')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { start: event.clientY, y: event.clientY, time: event.timeStamp, speed: 0 }
    ref.current.style.transition = 'none'
  }

  const onPointerMove = (event) => {
    const d = drag.current
    if (!d) return
    const elapsed = event.timeStamp - d.time
    if (elapsed > 0) d.speed = (event.clientY - d.y) / elapsed
    d.y = event.clientY
    d.time = event.timeStamp
    const distance = d.y - d.start
    // Pulling up resists, like a rubber band.
    ref.current.style.translate = `0 ${distance > 0 ? distance : -Math.sqrt(-distance) * 1.5}px`
  }

  const finish = (event) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    // Without the inline styles, the dialog springs on from where it was let go.
    ref.current.style.transition = ''
    ref.current.style.translate = ''
    const flicked = d.speed > CLOSE_SPEED && event.timeStamp - d.time < 60
    if (event.type === 'pointerup' && (d.y - d.start > CLOSE_DISTANCE || flicked)) {
      ref.current.close()
    }
  }

  return { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish }
}

/** A modal, and a sheet that can be pulled down on small screens. See open-dialog.js. */
export default function Dialog({ ref, title, onClose, children }) {
  const titleId = useId()
  const drag = useDrag(ref)

  return (
    <dialog
      ref={ref}
      className="dialog glass clear"
      aria-labelledby={titleId}
      // The backdrop counts as the dialog itself; everything else is inside it.
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
      onClose={onClose}
    >
      <Lens />
      <Light />
      <div className="dialog-body">
        <header className="dialog-header" {...drag}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => ref.current.close()}>
            <X />
          </button>
        </header>
        <div className="dialog-scroll">
          <FluidHeight>{children}</FluidHeight>
        </div>
      </div>
    </dialog>
  )
}
