import { MessageSquare, Search } from 'lucide-react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { CONTROL, PANEL, reducedMotion } from '../motion.js'
import FluidHeight from './FluidHeight.jsx'
import { Light } from './Glass.jsx'
import GlidingPill from './GlidingPill.jsx'
import Lens from './Lens.jsx'

const RECENT = 4 // chats shown before anything is typed
const MOST = 30
const touch = window.matchMedia('(pointer: coarse)')

function Body({ chats, commands, onOpenChat, onClose }) {
  const id = useId()
  const present = useIsPresent()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (text) => words.every((word) => text.toLowerCase().includes(word))
  const foundChats = chats
    .filter(({ title }) => matches(title))
    .slice(0, words.length ? MOST : RECENT)
    .map((chat) => ({
      id: chat.id,
      label: chat.title,
      icon: <MessageSquare />,
      run: (row) => onOpenChat(chat.id, row),
    }))
  const foundCommands = commands.filter(({ label, keywords = '' }) => matches(`${label} ${keywords}`))
  const groups = [
    { title: words.length ? 'Chats' : 'Recent chats', items: foundChats },
    { title: 'Actions', items: foundCommands },
  ].filter(({ items }) => items.length > 0)
  const items = groups.flatMap((group) => group.items)
  const active = Math.min(index, items.length - 1)

  useEffect(() => inputRef.current.focus(), [])

  const rowAt = (i) => listRef.current.querySelectorAll('[role="option"]')[i]

  const choose = (i) => {
    if (items[i]) onClose(items[i], rowAt(i))
  }

  const onKeyDown = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step && items.length) {
      event.preventDefault()
      const next = (active + step + items.length) % items.length
      setIndex(next)
      rowAt(next).scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      choose(active)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'Tab') event.preventDefault() // the arrows move through the list
  }

  let row = -1
  return (
    <div className="palette-layer" data-leaving={!present} onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <motion.div
        className="palette glass clear"
        role="dialog"
        aria-modal="true"
        aria-label="Search and commands"
        initial={{ opacity: 0, y: -72, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -32, scale: 0.97 }}
        transition={{ ...PANEL, opacity: { duration: 0.16 } }}
      >
        <Lens />
        <Light />
        <div className="palette-field">
          <Search />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search chats and actions"
            role="combobox"
            aria-label="Search chats and actions"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={`${id}-list`}
            aria-activedescendant={items.length ? `${id}-${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
            }}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="palette-close" tabIndex={-1} onClick={() => onClose()}>
            {touch.matches ? 'Cancel' : 'Esc'}
          </button>
        </div>
        <FluidHeight className="palette-results">
          <div ref={listRef} id={`${id}-list`} className="palette-list" role="listbox" aria-label="Results" data-scroller>
            {items.length > 0 && <GlidingPill target='[aria-selected="true"]' />}
            {groups.map((group) => (
              <div key={group.title} role="group" aria-label={group.title}>
                <h2 aria-hidden="true">{group.title}</h2>
                {group.items.map((item) => {
                  row += 1
                  const i = row
                  return (
                    <motion.div
                      key={item.id}
                      layout={reducedMotion.matches ? false : 'position'}
                      transition={CONTROL}
                      id={`${id}-${i}`}
                      className="palette-item"
                      role="option"
                      aria-selected={i === active}
                      onPointerMove={() => i !== active && setIndex(i)}
                      onClick={() => choose(i)}
                    >
                      {item.icon}
                      <span className="nav-title" data-morph-title>
                        {item.label}
                      </span>
                      {item.note && <span className="palette-note">{item.note}</span>}
                    </motion.div>
                  )
                })}
              </div>
            ))}
            {items.length === 0 && (
              <p className="palette-empty" role="status">
                Nothing matches “{query.trim()}”. Try fewer words.
              </p>
            )}
          </div>
        </FluidHeight>
      </motion.div>
    </div>
  )
}

/**
 * The command palette. `onClose` gets the chosen item and its row, if there is one.
 * A command is { id, label, icon, keywords?, note?, run(row) }.
 */
export default function Palette({ open, ...props }) {
  return <AnimatePresence>{open && <Body {...props} />}</AnimatePresence>
}
