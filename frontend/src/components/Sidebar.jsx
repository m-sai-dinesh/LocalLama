import { Boxes, PanelLeftClose, PanelLeftOpen, Search, Settings, SquarePen } from 'lucide-react'
import ChatList from './ChatList.jsx'
import Glass from './Glass.jsx'
import GlidingPill from './GlidingPill.jsx'
import Logo from './Logo.jsx'
import { PALETTE_KEYS } from './palette-keys.js'

export default function Sidebar({
  chatList,
  activeId,
  collapsed,
  onToggleCollapsed,
  onSelect,
  onNewChat,
  onSearch,
  onOpenModels,
  onOpenSettings,
}) {
  // Labels are hidden when the sidebar is collapsed, so tooltips stand in.
  const tip = (text) => (collapsed ? { 'data-tip': text, 'data-tip-side': 'right' } : {})

  return (
    <Glass as="aside" depth="thin" className="sidebar" data-collapsed={collapsed}>
      <div className="brand">
        <Logo />
        <span className="wordmark label">LocalLama</span>
        <button
          type="button"
          className="icon-button collapse"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          {...tip('Expand')}
          onClick={onToggleCollapsed}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>

      <nav className="side-nav" aria-label="Chats">
        <GlidingPill target='[aria-current="page"]'>
          <i className="active-dot" />
        </GlidingPill>
        <button
          type="button"
          className="nav-item"
          aria-label="New chat"
          aria-current={activeId === null ? 'page' : undefined}
          {...tip('New chat')}
          onClick={onNewChat}
        >
          <SquarePen />
          <span className="label">New chat</span>
        </button>
        <button type="button" className="nav-item" aria-label="Search" {...tip('Search')} onClick={onSearch}>
          <Search />
          <span className="label">Search</span>
          <kbd className="label">{PALETTE_KEYS}</kbd>
        </button>
        <div className="recents" data-scroller inert={collapsed}>
          <ChatList {...chatList} onSelect={onSelect} />
        </div>
      </nav>

      <div className="side-footer">
        <button type="button" className="nav-item" aria-label="Models" {...tip('Models')} onClick={(event) => onOpenModels(event.currentTarget)}>
          <Boxes />
          <span className="label">Models</span>
        </button>
        <button type="button" className="nav-item" aria-label="Settings" {...tip('Settings')} onClick={(event) => onOpenSettings(event.currentTarget)}>
          <Settings />
          <span className="label">Settings</span>
        </button>
      </div>
    </Glass>
  )
}
