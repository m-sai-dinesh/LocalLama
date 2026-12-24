import { useRef, useState } from 'react'
import ChatMenu from './ChatMenu.jsx'
import ChatRow from './ChatRow.jsx'

const DAY = 86_400_000

/** Sorts chats, newest first, into the pinned ones and the days the others were last used. */
const groupChats = (chats) => {
  const today = new Date().setHours(0, 0, 0, 0)
  const pinned = { title: 'Pinned', chats: chats.filter((chat) => chat.pinned) }
  const groups = [
    { title: 'Today', from: today, chats: [] },
    { title: 'Yesterday', from: today - DAY, chats: [] },
    { title: 'Last 7 days', from: today - 7 * DAY, chats: [] },
    { title: 'Last 30 days', from: today - 30 * DAY, chats: [] },
    { title: 'Older', from: -Infinity, chats: [] },
  ]
  for (const chat of chats) {
    if (chat.pinned) continue
    groups.find(({ from }) => Date.parse(chat.lastMessageAt) >= from).chats.push(chat)
  }
  return [pinned, ...groups].filter((group) => group.chats.length > 0)
}

/**
 * The saved chats, pinned ones first, then by day. `onSelect` also gets the row, which
 * opens into the chat, and `onDelete` the button that the question grows out of.
 */
export default function ChatList({ chats, ready, offlineReason, activeId, problem, onSelect, onEdit, onDelete }) {
  const [renamingId, setRenamingId] = useState(null)
  const [menu, setMenu] = useState({ id: null, open: false })
  const menuRef = useRef(null)
  const refocusRef = useRef(null) // the chat whose button gets the focus once it is back

  return (
    <>
      {offlineReason && (
        <p className="recents-note" role="status">
          {offlineReason} Trying again…
        </p>
      )}
      {!ready && !offlineReason && (
        <div className="recents-loading" role="status" aria-label="Loading chats">
          <i />
          <i />
          <i />
        </div>
      )}
      {ready && chats.length === 0 && <p className="recents-note">Your chats will show up here.</p>}
      {groupChats(chats).map((group) => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.chats.map((chat) => (
              <ChatRow
                key={chat.id}
                chat={chat}
                active={chat.id === activeId}
                problem={problem?.id === chat.id ? problem.text : null}
                menuOpen={menu.open && menu.id === chat.id}
                renaming={renamingId === chat.id}
                refocusRef={refocusRef}
                onSelect={onSelect}
                onMenu={(button) => {
                  setMenu({ id: chat.id, open: true })
                  menuRef.current.openAt(button)
                }}
                onCloseMenu={() => menuRef.current.close()}
                onRename={(title) => {
                  setRenamingId(null)
                  if (title && title !== chat.title) onEdit(chat, { title })
                }}
              />
            ))}
          </ul>
        </section>
      ))}
      <ChatMenu
        ref={menuRef}
        chat={chats.find((chat) => chat.id === menu.id)}
        onClose={() => setMenu((last) => ({ ...last, open: false }))}
        onRename={(chat) => setRenamingId(chat.id)}
        onPin={(chat) => {
          // The row moves to another group, so its button is made anew there.
          refocusRef.current = chat.id
          onEdit(chat, { pinned: !chat.pinned })
        }}
        onDelete={onDelete}
      />
    </>
  )
}
