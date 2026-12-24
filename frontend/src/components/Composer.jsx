import { ArrowUp, Square } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { anchorComposer, environment } from '../environment/engine.js'
import Glass from './Glass.jsx'

const PULL = 0.28 // how far the send button leans towards the pointer
const REACH = 70 // px

/** Leans an element towards a pointer that comes near. */
function useMagnet() {
  const ref = useRef(null)
  const onPointerMove = (event) => {
    if (event.pointerType === 'touch') return
    const el = ref.current
    // Measured without the lean itself, or the button would chase the pointer.
    const { left, top, width, height } = el.parentElement.getBoundingClientRect()
    const x = event.clientX - (left + width / 2)
    const y = event.clientY - (top + height / 2)
    const near = Math.hypot(x, y) < REACH && !el.disabled
    el.style.translate = near ? `${x * PULL}px ${y * PULL}px` : ''
  }
  const onPointerLeave = () => {
    ref.current.style.translate = ''
  }
  return [ref, { onPointerMove, onPointerLeave }]
}

/** While the model is `working` on a reply, the send button stops it instead. */
export default function Composer({ ref, draft, busy, working, onChange, onSend, onStop, children }) {
  const canSend = draft.trim() !== '' && !busy
  const [sendRef, magnet] = useMagnet()

  // Grow with the text; CSS max-height decides where it starts scrolling.
  useLayoutEffect(() => {
    const el = ref.current
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [ref, draft])

  const submit = (event) => {
    event.preventDefault()
    if (canSend) onSend(draft.trim())
  }

  // The second press of a double click on Send lands here, and isn't meant to stop anything.
  const stop = (event) => event.detail < 2 && onStop()

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
  }

  return (
    <Glass as="form" layered ref={anchorComposer} className="composer" onSubmit={submit} {...magnet}>
      {/* Light circles the rim while the model works */}
      {working && (
        <span className="orbit" aria-hidden="true">
          <i />
        </span>
      )}
      <textarea
        ref={ref}
        rows={1}
        value={draft}
        placeholder="Message LocalLama"
        aria-label="Message"
        onChange={(event) => {
          environment.typing()
          onChange(event.target.value)
        }}
        onKeyDown={onKeyDown}
      />
      <div className="composer-controls">
        {children}
        <span className="send-place">
          <button
            ref={sendRef}
            type={working ? 'button' : 'submit'}
            className="send"
            aria-label={working ? 'Stop the reply' : 'Send message'}
            data-tip={working ? 'Stop' : undefined}
            disabled={!working && !canSend}
            onClick={working ? stop : undefined}
          >
            <span className="swap" data-on={working}>
              <ArrowUp />
              <Square />
            </span>
          </button>
        </span>
      </div>
    </Glass>
  )
}
