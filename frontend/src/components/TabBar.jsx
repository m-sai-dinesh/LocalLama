import { Boxes, MessagesSquare, Settings, SquarePen } from 'lucide-react'
import Glass from './Glass.jsx'
import GlidingPill from './GlidingPill.jsx'

/** Takes the place of the sidebar on small screens. */
export default function TabBar({ activeId, onNewChat, onOpenChats, onOpenModels, onOpenSettings }) {
  const tabs = [
    { label: 'New chat', icon: <SquarePen />, onClick: () => onNewChat(), current: activeId === null },
    { label: 'Chats', icon: <MessagesSquare />, onClick: onOpenChats, current: activeId !== null },
    { label: 'Models', icon: <Boxes />, onClick: onOpenModels },
    { label: 'Settings', icon: <Settings />, onClick: onOpenSettings },
  ]
  return (
    <Glass as="nav" className="tab-bar" aria-label="Main">
      <GlidingPill target='[aria-current="page"]' />
      {tabs.map(({ label, icon, onClick, current }) => (
        <button key={label} type="button" className="tab-item" aria-current={current ? 'page' : undefined} onClick={(event) => onClick(event.currentTarget)}>
          {icon}
          {label}
        </button>
      ))}
    </Glass>
  )
}
