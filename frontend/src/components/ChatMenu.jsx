import { Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Light } from './Glass.jsx'
import GlidingPill from './GlidingPill.jsx'
import Lens from './Lens.jsx'

const GAP = 6
const EDGE = 8

/** The size the menu will have. It is measured without being shown, so nothing starts to move. */
const measure = (menu) => {
  menu.style.transition = 'none'
  menu.style.display = 'block'
  const size = { width: menu.offsetWidth, height: menu.offsetHeight }
  menu.style.display = ''
  void menu.offsetWidth // hidden again before it may move
  menu.style.transition = ''
  return size
}

/**
 * The menu of a chat in the list. There is one per list; `ref` has openAt(button) and
 * close(). As a popover it lies above everything, and the browser closes it on Escape
 * or a press outside.
 *
 * It is a drop of glass that starts in the shape and place of the button, flows out
 * into the menu, and runs back when it closes. CSS moves it, so it can turn round.
 */
export default function ChatMenu({ ref, chat, onClose, onRename, onPin, onDelete }) {
  const [at, setAt] = useState(null) // the item with the focus, which carries the pill
  const menuRef = useRef(null)
  const buttonRef = useRef(null)

  useImperativeHandle(ref, () => ({
    openAt(button) {
      const menu = menuRef.current
      buttonRef.current = button
      const { width, height } = measure(menu)
      const box = button.getBoundingClientRect()
      const size = button.offsetWidth // the box is smaller while the button is pressed
      const x = box.left + box.width / 2 - size / 2
      const y = box.top + box.height / 2 - size / 2
      const left = Math.max(EDGE, Math.min(x, window.innerWidth - width - EDGE))
      const up = y + size + GAP + height > window.innerHeight - EDGE
      const top = up ? Math.max(EDGE, y - GAP - height) : y + size + GAP
      menu.style.left = `${left}px`
      menu.style.top = `${top}px`
      menu.style.setProperty('--drop-at', `${x - left}px ${y - top}px`)
      menu.style.setProperty('--drop-scale', `${size / width} ${size / height}`)
      menu.showPopover()
      menu.querySelector('[role="menuitem"]').focus()
    },
    close: () => menuRef.current.hidePopover(),
  }))

  // It doesn't move along with its button, so it closes when that moves away.
  useEffect(() => {
    const onScroll = (event) => {
      if (event.target.contains(buttonRef.current)) menuRef.current.hidePopover()
    }
    const onResize = () => menuRef.current.hidePopover()
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  const onKeyDown = (event) => {
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]')]
    const index = items.indexOf(document.activeElement)
    const target = {
      ArrowDown: items[(index + 1) % items.length],
      ArrowUp: items[(index - 1 + items.length) % items.length],
      Home: items[0],
      End: items[items.length - 1],
    }[event.key]

    if (target) {
      event.preventDefault()
      target.focus()
    } else if (event.key === 'Tab') menuRef.current.hidePopover()
  }

  const item = (id, icon, label, run, className = '') => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={`menu-item ${className}`}
      data-at={at === id}
      onFocus={() => setAt(id)}
      onPointerMove={(event) => event.currentTarget.focus()}
      onClick={() => {
        // Closing first gives the focus back to the button.
        menuRef.current.hidePopover()
        if (chat) run(buttonRef.current)
      }}
    >
      {icon}
      <span className="menu-name">{label}</span>
    </button>
  )

  return (
    <div
      ref={menuRef}
      className="chat-menu glass clear"
      popover="auto"
      onToggle={(event) => {
        if (event.newState !== 'closed') return
        setAt(null) // so the pill doesn't come sliding from the last item next time
        onClose()
      }}
    >
      <Lens />
      <Light />
      <div className="menu-items" role="menu" aria-label={`Options for ${chat?.title ?? 'chat'}`} onKeyDown={onKeyDown}>
        <GlidingPill target='[data-at="true"]' />
        {item('rename', <Pencil />, 'Rename', () => onRename(chat))}
        {item('pin', chat?.pinned ? <PinOff /> : <Pin />, chat?.pinned ? 'Unpin' : 'Pin', () => onPin(chat))}
        {item('delete', <Trash2 />, 'Delete', (button) => onDelete(chat, button), 'menu-footer danger')}
      </div>
    </div>
  )
}
