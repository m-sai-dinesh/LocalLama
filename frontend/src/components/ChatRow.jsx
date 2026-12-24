import { useEffect, useRef } from 'react'

const TITLE_LENGTH = 120 // the backend cuts titles here

/** The title as a field. `onDone` gets the new title, or null to leave it as it was. */
function Rename({ title, active, onDone }) {
  const inputRef = useRef(null)
  const doneRef = useRef(false)

  useEffect(() => {
    inputRef.current.focus()
    inputRef.current.select()
  }, [])

  const finish = (value, byKey) => {
    // Taking the field away can blur it, which would finish a second time.
    if (doneRef.current) return
    doneRef.current = true
    onDone(value, byKey)
  }

  return (
    // The highlight of the active chat stays behind it.
    <div className="chat-rename" aria-current={active ? 'page' : undefined}>
      <input
        ref={inputRef}
        defaultValue={title}
        maxLength={TITLE_LENGTH}
        aria-label="Chat name"
        autoComplete="off"
        enterKeyHint="done"
        onBlur={(event) => finish(event.target.value.trim(), false)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key !== 'Enter' && event.key !== 'Escape') return
          event.preventDefault() // Escape would also close the dialog around the list
          finish(event.key === 'Enter' ? event.currentTarget.value.trim() : null, true)
        }}
      />
    </div>
  )
}

/** One saved chat: a link to it, and the button that opens its menu. */
export default function ChatRow({
  chat,
  active,
  problem,
  menuOpen,
  renaming,
  refocusRef,
  onSelect,
  onMenu,
  onCloseMenu,
  onRename,
}) {
  const buttonRef = useRef(null)
  const wasOpenRef = useRef(false)

  // After a rename, or after pinning has moved the row, carry on from the same button.
  useEffect(() => {
    if (renaming || refocusRef.current !== chat.id) return
    refocusRef.current = null
    buttonRef.current.focus({ preventScroll: true })
  }, [renaming, chat.id, refocusRef])

  return (
    <li className="chat-row" data-active={active} data-menu={menuOpen}>
      {renaming ? (
        <Rename
          title={chat.title}
          active={active}
          onDone={(title, byKey) => {
            if (byKey) refocusRef.current = chat.id
            onRename(title)
          }}
        />
      ) : (
        <>
          <a
            className="nav-item"
            href={`/chats/${chat.id}`}
            title={chat.title}
            aria-current={active ? 'page' : undefined}
            onClick={(event) => {
              // Leave opening in a new tab or window to the browser.
              if (event.ctrlKey || event.metaKey || event.shiftKey) return
              event.preventDefault()
              onSelect(chat.id, event.currentTarget)
            }}
          >
            <span className="nav-title" data-morph-title>
              {chat.title}
            </span>
          </a>
          <span className="chat-options">
            <button
              type="button"
              ref={buttonRef}
              className="icon-button small"
              aria-label={`Options for ${chat.title}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              // The press itself closes an open menu, so the click must not open it again.
              onPointerDown={() => (wasOpenRef.current = menuOpen)}
              onClick={(event) => {
                if (wasOpenRef.current) onCloseMenu()
                else onMenu(event.currentTarget)
                wasOpenRef.current = false
              }}
            >
              <span className="dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </button>
          </span>
        </>
      )}
      {problem && (
        <p className="chat-problem" role="alert">
          {problem}
        </p>
      )}
    </li>
  )
}
