import { Check, ChevronsUpDown, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Light } from './Glass.jsx'
import GlidingPill from './GlidingPill.jsx'
import { usePopover } from './usePopover.js'

const ITEM_HEIGHT = 44
const MAX_MENU_HEIGHT = 380
const EDGE = 24
const MANAGE = Symbol('manage')

export default function ModelPicker({ models, loaded, selected, onSelect, onManage }) {
  const { open, setOpen, rootRef, buttonRef } = usePopover()
  const [placement, setPlacement] = useState({ side: 'up' })
  const [at, setAt] = useState(null) // the item with the focus, which carries the pill
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const menu = menuRef.current
    const target = menu.querySelector('[aria-checked="true"]') ?? menu.querySelector('[role^="menuitem"]')
    target.focus()
  }, [open])

  // Open upwards when the menu fits there, otherwise on the roomier side.
  const toggle = () => {
    const { top, bottom } = buttonRef.current.getBoundingClientRect()
    const above = top - EDGE
    const below = window.innerHeight - bottom - EDGE
    const height = Math.min((models.length + 1) * ITEM_HEIGHT + 24, MAX_MENU_HEIGHT)
    const side = above >= height || above >= below ? 'up' : 'down'
    setPlacement({ side, maxHeight: Math.min(side === 'down' ? below : above, MAX_MENU_HEIGHT) })
    setOpen(!open)
  }

  const close = () => {
    setOpen(false)
    buttonRef.current.focus()
  }

  const onMenuKeyDown = (event) => {
    const items = [...menuRef.current.querySelectorAll('[role^="menuitem"]')]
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
    } else if (event.key === 'Tab') setOpen(false)
  }

  return (
    <div className="model-picker" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className="model-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${selected?.name ?? 'none'}`}
        onClick={toggle}
      >
        <span className="model-button-name">{selected?.name ?? 'Choose a model'}</span>
        <ChevronsUpDown />
      </button>

      {/* Always rendered, so it can animate out as well as in. */}
      <div className="menu glass thick" data-side={placement.side} data-open={open}>
        <Light />
        <div
          ref={menuRef}
          className="menu-items"
          role="menu"
          aria-label="Choose a model"
          style={{ maxHeight: placement.maxHeight }}
          onKeyDown={onMenuKeyDown}
        >
          <GlidingPill target='[data-at="true"]' />
          {models.map((model) => (
            <button
              key={model.id}
              type="button"
              role="menuitemradio"
              aria-checked={model.id === selected?.id}
              tabIndex={-1}
              className="menu-item"
              data-at={at === model.id}
              onFocus={() => setAt(model.id)}
              onPointerMove={(event) => event.currentTarget.focus()}
              onClick={() => {
                onSelect(model.id)
                close()
              }}
            >
              <Check className="menu-check" />
              <span className="menu-name">{model.name}</span>
              {loaded.includes(model.id) && <span className="menu-note">In memory</span>}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="menu-item menu-footer"
            data-at={at === MANAGE}
            onFocus={() => setAt(MANAGE)}
            onPointerMove={(event) => event.currentTarget.focus()}
            onClick={(event) => {
              setOpen(false)
              onManage(event.currentTarget)
            }}
          >
            <SlidersHorizontal />
            <span className="menu-name">Manage models</span>
          </button>
        </div>
      </div>
    </div>
  )
}
