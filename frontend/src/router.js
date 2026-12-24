import { useEffect, useState } from 'react'

const readChatId = () => window.location.pathname.match(/^\/chats\/([A-Za-z0-9]+)\/?$/)?.[1] ?? null

/** The chat in the address, /chats/<code>, or null for a new chat at /. */
export function useChatAddress() {
  const [chatId, setChatId] = useState(readChatId)

  // Back and forward
  useEffect(() => {
    const onPopState = () => setChatId(readChatId())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const goTo = (id) => {
    if (id !== readChatId()) window.history.pushState(null, '', id ? `/chats/${id}` : '/')
    setChatId(id)
  }

  return [chatId, goTo]
}

export { readChatId }
