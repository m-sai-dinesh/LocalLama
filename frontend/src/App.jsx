import { Boxes, Gauge, Moon, PanelLeft, Search, Settings as SettingsIcon, SquarePen, Sun } from 'lucide-react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addQuery,
  changeChat,
  createChat,
  deleteChat,
  deleteChats,
  getChat,
  listChats,
  listModels,
  loadModel,
  stopReply,
  streamReply,
} from './api.js'
import { useAppearance } from './appearance.js'
import ChatList from './components/ChatList.jsx'
import Composer from './components/Composer.jsx'
import DeleteChat from './components/DeleteChat.jsx'
import Dialog from './components/Dialog.jsx'
import Glass from './components/Glass.jsx'
import ModelPicker from './components/ModelPicker.jsx'
import Models from './components/Models.jsx'
import Palette from './components/Palette.jsx'
import Settings from './components/Settings.jsx'
import Sheet, { SheetLoading } from './components/Sheet.jsx'
import Sidebar from './components/Sidebar.jsx'
import SystemMonitor from './components/SystemMonitor.jsx'
import TabBar from './components/TabBar.jsx'
import ThemeToggle from './components/ThemeToggle.jsx'
import Thread from './components/Thread.jsx'
import Tooltip from './components/Tooltip.jsx'
import { openDialog } from './components/open-dialog.js'
import { usePopover } from './components/usePopover.js'
import Welcome from './components/Welcome.jsx'
import { environment } from './environment/engine.js'
import Environment from './environment/Environment.jsx'
import { measureOrigin } from './motion.js'
import { useProfile } from './profile.js'
import { readChatId, useChatAddress } from './router.js'
import { readText, write } from './storage.js'
import { describeStatus, isCloud, useSystem } from './system.js'
import { useTheme } from './theme.js'

const NEW = 'new' // where drafts and notices of an unsent chat are kept
const RETRY_AFTER = 2000
const CHECK_REPLY_AFTER = 1500
const SIDEBAR_KEY = 'localbot-sidebar'
let pendingCount = 0

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default function App() {
  // A chat has no `messages` until it is opened; the list only carries titles.
  const [chats, setChats] = useState([])
  const [models, setModels] = useState([])
  const [modelProblem, setModelProblem] = useState(null)
  const [ready, setReady] = useState(false)
  const [offlineReason, setOfflineReason] = useState(null)
  const [chatId, goTo] = useChatAddress()
  const [newChatModelId, setNewChatModelId] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [sending, setSending] = useState(false)
  // { chatId, text, retry? }, where retry is { reply, previous } or 'open'
  const [notice, setNotice] = useState(null)
  const [chatProblem, setChatProblem] = useState(null) // { id, text }: a rename or pin that failed
  const [deleting, setDeleting] = useState(null) // { chat, from }: what the delete dialog asks about
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [origin, setOrigin] = useState(null) // { id, box, title }: what the open chat grew out of
  const [collapsed, setCollapsed] = useState(() => readText(SIDEBAR_KEY) === 'collapsed')
  const [modelsOpen, setModelsOpen] = useState(false)
  const [systemChanges, setSystemChanges] = useState(0)
  const [warming, setWarming] = useState(null) // the model being loaded because someone is typing
  const theme = useTheme()
  const [appearance, updateAppearance] = useAppearance()
  const [profile, updateProfile] = useProfile()
  const monitor = usePopover()
  const composerRef = useRef(null)
  const settingsRef = useRef(null)
  const modelsRef = useRef(null)
  const chatsRef = useRef(null)
  const beforePaletteRef = useRef(null)
  const openingRef = useRef(new Set())
  const deletedRef = useRef(new Set()) // their unfinished replies end without a notice
  const warmedRef = useRef(null) // the model asked for since the message was begun

  const place = chatId ?? NEW
  const active = chats.find((chat) => chat.id === chatId)
  const messages = active?.messages
  const missing = ready && chatId !== null && !active
  const draft = drafts[place] ?? ''
  const modelId = active?.modelId ?? newChatModelId ?? models[0]?.id
  // A saved chat may use a model that has since been removed from Ollama.
  const model =
    models.find((m) => m.id === modelId) ?? (modelId ? { id: modelId, name: modelId } : null)
  const busy =
    !model ||
    sending ||
    (chatId !== null && !messages) ||
    Boolean(messages?.at(-1)?.pending)

  // What the model is doing, in whichever chat.
  const replying = chats.map((chat) => chat.messages?.at(-1)).find((m) => m?.pending)?.phase
  const activity = replying ?? (warming ? 'loading' : 'idle')
  const { system, history } = useSystem(
    monitor.open || modelsOpen || activity === 'loading',
    `${activity}${systemChanges}`,
  )
  let shownNotice = notice?.chatId === place ? notice : null
  if (!shownNotice && modelProblem) shownNotice = { text: modelProblem, retry: 'models' }
  const stats = messages?.findLast((message) => message.stats)?.stats

  useEffect(() => environment.setActivity(activity), [activity])
  useEffect(() => environment.setWelcome(chatId === null), [chatId])

  useEffect(() => {
    document.title = active ? `${active.title} – LocalLama` : 'LocalLama'
  }, [active])

  useEffect(() => {
    let ignore = false
    let timer
    // The page can open before the backend is up, so keep trying until it answers.
    const load = () => Promise.all([listModels(), listChats()]).then(
      ([ollama, saved]) => {
        if (ignore) return
        setModels(ollama.models)
        setModelProblem(ollama.problem)
        // Keep anything started while the list was loading.
        setChats((all) => [
          ...all,
          ...saved.filter((chat) => !all.some((c) => c.id === chat.id)),
        ])
        setReady(true)
        setOfflineReason(null)
      },
      (error) => {
        if (ignore) return
        setOfflineReason(error.message)
        timer = setTimeout(load, RETRY_AFTER)
      },
    )
    load()
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [])

  const updateChat = useCallback(
    (id, change) => setChats((all) => all.map((chat) => (chat.id === id ? change(chat) : chat))),
    [],
  )

  /** Loads the model at the first letter of a message, so it is ready when that is sent. */
  const warmUp = async (begun) => {
    if (!modelId || isCloud(modelId)) return
    if (!begun && warmedRef.current === modelId) return
    if (warming === modelId) return
    warmedRef.current = modelId
    // Asked for even if it is in memory: that keeps it there, and answers at once.
    if (!system?.loaded.some((m) => m.id === modelId)) setWarming(modelId)
    // If it fails, sending the message tries again and says what is wrong.
    await loadModel(modelId).catch(() => {})
    setWarming((id) => (id === modelId ? null : id))
  }

  const setDraft = (text) => {
    if (text) warmUp(!draft)
    setDrafts((all) => ({ ...all, [place]: text }))
  }

  const receiveReply = async (id, queryId, previous) => {
    const pendingId = `pending-${pendingCount++}`
    const changePending = (change) =>
      updateChat(id, (chat) => ({
        ...chat,
        messages: chat.messages.flatMap((m) => (m.id === pendingId ? change(m) : [m])),
      }))

    const pending = { id: pendingId, key: pendingId, queryId, role: 'assistant', text: '', pending: true, phase: 'thinking' }
    updateChat(id, (chat) => ({
      ...chat,
      messages: [...chat.messages.filter((m) => m !== previous), { ...pending, modelId: chat.modelId }],
    }))
    setNotice(null)

    try {
      for await (const event of streamReply(id, queryId, Boolean(previous))) {
        if (event.done) {
          changePending(() => [{ ...event.done, key: pendingId }])
          environment.ripple(0.55)
          if (event.cut) {
            setNotice({ chatId: id, text: 'This reply reached the length limit. Ask it to continue for more.' })
          }
        } else if (event.stopped) {
          changePending(() => (previous ? [previous] : []))
          if (!previous) {
            setNotice({ chatId: id, text: 'Stopped before the reply began.', retry: { reply: queryId } })
          }
        } else if (event.state) {
          changePending((m) => [{ ...m, phase: event.state }])
        } else {
          changePending((m) => [{ ...m, phase: 'generating', text: m.text + event.text }])
        }
      }
    } catch (error) {
      // An unfinished reply isn't saved, so don't leave half of it on screen.
      changePending(() => (previous ? [previous] : []))
      if (deletedRef.current.has(id)) return
      environment.fail()
      setNotice({
        chatId: id,
        text: `No reply. ${error.message}`,
        retry: { reply: queryId, previous },
      })
    }
  }

  /** Loads a chat's messages, and waits for a reply that is still being written. */
  const loadMessages = useCallback(
    async (id) => {
      if (openingRef.current.has(id)) return
      openingRef.current.add(id)
      try {
        let saved = await getChat(id)
        const waiting = {
          id: `pending-${pendingCount++}`,
          role: 'assistant',
          text: '',
          pending: true,
          phase: 'generating',
          modelId: saved.modelId,
        }
        if (saved.replying) {
          // A reply being rewritten still has its old version saved.
          const before = saved.messages.at(-1).role === 'user' ? saved.messages : saved.messages.slice(0, -1)
          updateChat(id, (chat) => ({ ...chat, messages: [...before, { ...waiting, queryId: before.at(-1).id }] }))
          while (saved.replying) {
            await wait(CHECK_REPLY_AFTER)
            saved = await getChat(id)
          }
        }
        updateChat(id, (chat) => ({ ...chat, messages: saved.messages }))
        const last = saved.messages.at(-1)
        if (last?.role === 'user') {
          setNotice({
            chatId: id,
            text: 'Your last message has no reply yet.',
            retry: { reply: last.id },
          })
        }
      } catch (error) {
        updateChat(id, (chat) => ({ ...chat, messages: undefined }))
        setNotice({ chatId: id, text: error.message, retry: 'open' })
      } finally {
        openingRef.current.delete(id)
      }
    },
    [updateChat],
  )

  // However a chat was opened: from the list, by its address, or with back and forward.
  const needsMessages = Boolean(active) && !messages && notice?.chatId !== chatId
  useEffect(() => {
    // It only sets state once the backend has answered.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (needsMessages) loadMessages(chatId)
  }, [needsMessages, chatId, loadMessages])

  const retry = (event) => {
    if (!shownNotice.retry) return
    if (shownNotice.retry === 'models') openModels(event.currentTarget)
    // Without its notice, the chat is loaded again by the effect above.
    else if (shownNotice.retry === 'open') setNotice(null)
    else receiveReply(chatId, shownNotice.retry.reply, shownNotice.retry.previous)
  }

  /** Opens a chat. It grows out of `row`, the element that was pressed. */
  const openChat = (id, row) => {
    setNotice(null)
    if (id !== null && id !== chatId) {
      setOrigin(row ? { id, ...measureOrigin(row) } : null)
      environment.recede()
    }
    goTo(id)
  }

  const openPalette = () => {
    beforePaletteRef.current = document.activeElement
    setPaletteOpen(true)
  }

  const closePalette = (item, row) => {
    setPaletteOpen(false)
    // Runs before what the item does, which may move the focus somewhere else.
    requestAnimationFrame(() => beforePaletteRef.current?.focus({ preventScroll: true }))
    item?.run(row)
  }

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      if (document.querySelector('dialog[open]')) return
      if (paletteOpen) closePalette()
      else openPalette()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  const startNewChat = () => {
    openChat(null)
    // The box may only just be coming back, after an address without a chat.
    requestAnimationFrame(() => composerRef.current.focus())
  }

  // Both grow out of `from`, the element that was pressed.
  const openSettings = (from) => openDialog(settingsRef.current, from)

  const openModels = (from) => {
    setModelsOpen(true)
    openDialog(modelsRef.current, from)
  }

  const toggleCollapsed = () => {
    write(SIDEBAR_KEY, collapsed ? null : 'collapsed')
    setCollapsed(!collapsed)
  }

  /** Deletes every chat. The name and location in Settings stay. */
  const clearChats = async () => {
    await deleteChats()
    setChats([])
    goTo(null)
    setDrafts({})
    setNotice(null)
  }

  /** Renames or pins a chat. It shows at once, and is undone if it can't be saved. */
  const editChat = async (chat, changes) => {
    const before = Object.fromEntries(Object.keys(changes).map((key) => [key, chat[key]]))
    setChatProblem(null)
    updateChat(chat.id, (c) => ({ ...c, ...changes }))
    try {
      await changeChat(chat.id, changes)
    } catch (error) {
      updateChat(chat.id, (c) => ({ ...c, ...before }))
      setChatProblem({ id: chat.id, text: `Not saved. ${error.message}` })
    }
  }

  /** Deletes one chat. If it is the open one, a new chat takes its place. */
  const removeChat = async (id) => {
    deletedRef.current.add(id)
    try {
      await deleteChat(id)
    } catch (error) {
      deletedRef.current.delete(id)
      throw error
    }
    setChats((all) => all.filter((chat) => chat.id !== id))
    setDrafts((all) => ({ ...all, [id]: '' }))
    if (readChatId() === id) goTo(null)
  }

  const selectModel = async (id) => {
    setNewChatModelId(id)
    if (!active) return
    const previous = active.modelId
    updateChat(chatId, (chat) => ({ ...chat, modelId: id }))
    try {
      await changeChat(chatId, { modelId: id })
    } catch (error) {
      updateChat(chatId, (chat) => ({ ...chat, modelId: previous }))
      setNotice({ chatId, text: `Model not changed. ${error.message}` })
    }
  }

  const send = async (text) => {
    // The message appears once it is saved. If saving fails, it stays in the box.
    setNotice(null)
    setSending(true)
    environment.ripple()
    let chat
    try {
      if (active) {
        const message = await addQuery(chatId, text)
        chat = { id: chatId, lastMessageAt: message.createdAt, messages: [...messages, message] }
      } else chat = await createChat(modelId, text)
    } catch (error) {
      environment.fail()
      setNotice({ chatId: place, text: `Message not sent. ${error.message}` })
      return
    } finally {
      setSending(false)
    }

    // The chat you just used moves to the top of the list.
    setChats((all) => {
      // It may have been renamed, pinned or deleted while the message was on its way.
      const before = all.find((c) => c.id === chat.id)
      if (active && !before) return all
      return [{ ...before, ...chat }, ...all.filter((c) => c.id !== chat.id)]
    })
    if (!active) setOrigin({ id: chat.id, ...measureOrigin(composerRef.current.form) })
    if (readChatId() === chatId) goTo(chat.id)
    setDrafts((all) => (all[place]?.trim() === text ? { ...all, [place]: '' } : all))

    await receiveReply(chat.id, chat.messages.at(-1).id)
  }

  const regenerate = () => {
    const question = messages.findLast((message) => message.role === 'user')
    receiveReply(chatId, question.id, messages.at(-1))
  }

  const stop = () =>
    stopReply(chatId, messages.at(-1).queryId).catch((error) =>
      setNotice({ chatId, text: `The reply could not be stopped. ${error.message}` }),
    )

  const otherTheme = theme.theme === 'dark' ? 'light' : 'dark'
  const commands = [
    { id: 'new', label: 'New chat', icon: <SquarePen />, run: startNewChat },
    ...models
      .filter((m) => m.id !== modelId)
      .map((m) => ({
        id: `use-${m.id}`,
        label: `Use ${m.name}`,
        keywords: 'switch model',
        icon: <Boxes />,
        run: () => selectModel(m.id),
      })),
    {
      id: 'theme',
      label: `Switch to ${otherTheme} mode`,
      keywords: 'theme appearance',
      icon: otherTheme === 'dark' ? <Moon /> : <Sun />,
      run: (row) => theme.choose(otherTheme, row),
    },
    { id: 'monitor', label: 'Show system monitor', keywords: 'cpu memory', icon: <Gauge />, run: () => monitor.setOpen(true) },
    { id: 'models', label: 'Manage models', keywords: 'download load delete', icon: <Boxes />, run: openModels },
    { id: 'settings', label: 'Open settings', keywords: 'preferences name location', icon: <SettingsIcon />, run: openSettings },
    {
      id: 'sidebar',
      label: collapsed ? 'Expand sidebar' : 'Collapse sidebar',
      icon: <PanelLeft />,
      run: toggleCollapsed,
    },
  ]

  // For both lists of chats: the sidebar, and the dialog on small screens.
  const chatList = {
    chats,
    ready,
    offlineReason,
    activeId: chatId,
    problem: chatProblem,
    onEdit: editChat,
    onDelete: (chat, from) => setDeleting({ chat, from }),
  }

  const canRegenerate = messages?.at(-1)?.role === 'assistant' && !busy

  return (
    <MotionConfig reducedMotion="user">
      <Environment theme={theme.theme} appearance={appearance} />
      <div className="window" data-collapsed={collapsed} data-receded={paletteOpen} inert={paletteOpen}>
        <Sidebar
          chatList={chatList}
          activeId={chatId}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          onSelect={openChat}
          onNewChat={startNewChat}
          onSearch={openPalette}
          onOpenModels={openModels}
          onOpenSettings={openSettings}
        />

        <main className="main">
          <AnimatePresence initial={false}>
            {chatId !== null && !missing && (
              <Sheet key={chatId} origin={origin?.id === chatId ? origin : null} title={active?.title}>
                {messages ? (
                  <Thread messages={messages} onRegenerate={canRegenerate ? regenerate : undefined} />
                ) : (
                  !shownNotice && <SheetLoading />
                )}
              </Sheet>
            )}
          </AnimatePresence>
          {missing && (
            <div className="missing">
              <h1>This chat doesn’t exist</h1>
              <p>It may have been deleted, or the address is incomplete.</p>
              <button type="button" className="button primary" onClick={startNewChat}>
                Start a new chat
              </button>
            </div>
          )}

          <header className="toolbar">
            <SystemMonitor
              popover={monitor}
              system={system}
              history={history}
              activity={activity}
              modelId={modelId}
              stats={stats}
            />
            <ThemeToggle theme={theme.theme} onChoose={theme.choose} />
          </header>

          <div className="dock" data-centered={chatId === null} hidden={missing}>
            <Welcome
              profile={profile}
              hidden={chatId !== null}
              onSetUp={openSettings}
            />
            {shownNotice && (
              <Glass depth="thick" className="notice" role="alert">
                {shownNotice.text}
                {shownNotice.retry && (
                  <button type="button" className="text-button" onClick={retry}>
                    {shownNotice.retry === 'models' ? 'Manage models' : 'Try again'}
                  </button>
                )}
              </Glass>
            )}
            <Composer
              ref={composerRef}
              draft={draft}
              busy={busy}
              working={Boolean(messages?.at(-1)?.pending)}
              onChange={setDraft}
              onSend={send}
              onStop={stop}
            >
              <ModelPicker
                models={models}
                loaded={system?.loaded.map((m) => m.id) ?? []}
                selected={model}
                onSelect={selectModel}
                onManage={openModels}
              />
            </Composer>
            <p className="below" aria-hidden={chatId !== null}>
              {describeStatus(modelId, system)}
            </p>
          </div>
        </main>
        <TabBar
          activeId={chatId}
          onNewChat={startNewChat}
          onOpenChats={(from) => openDialog(chatsRef.current, from)}
          onOpenModels={openModels}
          onOpenSettings={openSettings}
        />
      </div>
      <Palette open={paletteOpen} chats={chats} commands={commands} onOpenChat={openChat} onClose={closePalette} />
      {/* Small screens only: the list that the sidebar shows elsewhere. */}
      <Dialog ref={chatsRef} title="Chats">
        <div className="chats-sheet">
          <button
            type="button"
            className="field search-field"
            onClick={() => {
              chatsRef.current.close()
              openPalette()
            }}
          >
            <Search />
            Search chats and actions
          </button>
          <ChatList
            {...chatList}
            onSelect={(id, row) => {
              openChat(id, row)
              chatsRef.current.close()
            }}
          />
        </div>
      </Dialog>
      <DeleteChat request={deleting} onDelete={removeChat} />
      <Settings
        ref={settingsRef}
        profile={profile}
        onProfile={updateProfile}
        theme={theme}
        appearance={appearance}
        onAppearance={updateAppearance}
        onClear={clearChats}
      />
      <Models
        ref={modelsRef}
        models={models}
        problem={modelProblem}
        system={system}
        onModels={(list) => {
          setModels(list.models)
          setModelProblem(list.problem)
        }}
        onSystemChange={() => setSystemChanges((n) => n + 1)}
        onOpenChange={setModelsOpen}
      />
      <Tooltip />
    </MotionConfig>
  )
}
