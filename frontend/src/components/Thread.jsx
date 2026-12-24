import { ArrowDown } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { reducedMotion } from '../motion.js'
import Message from './Message.jsx'

const NEAR_BOTTOM = 80
const GLIDE = 0.16 // share of the remaining distance covered per frame

// A reply gets a new id once it is saved; `key` keeps it the same element.
const keyOf = (message) => message.key ?? message.id

// Rendered with a key per chat, so each chat opens at its latest message.
export default function Thread({ messages, onRegenerate }) {
  const scrollRef = useRef(null)
  const followRef = useRef(true)
  const lastTopRef = useRef(0)
  const [opened] = useState(() => new Set(messages.map(keyOf)))
  const [behind, setBehind] = useState(false)

  // Sending always scrolls to the new message.
  useLayoutEffect(() => {
    followRef.current = true
  }, [messages.length])

  // Glide along as the conversation grows, unless the reader has scrolled up.
  useLayoutEffect(() => {
    const el = scrollRef.current
    let frame = 0
    el.scrollTop = el.scrollHeight

    const glide = () => {
      frame = 0
      const before = el.scrollTop
      const left = el.scrollHeight - el.clientHeight - before
      if (!followRef.current || left < 1) return
      el.scrollTop = before + (reducedMotion.matches ? left : Math.max(1, left * GLIDE))
      if (el.scrollTop !== before) frame = requestAnimationFrame(glide)
    }
    const observer = new ResizeObserver(() => {
      frame ||= requestAnimationFrame(glide)
    })
    observer.observe(el)
    observer.observe(el.firstElementChild)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  // Gliding only moves down, so moving up is always the reader.
  const onScroll = () => {
    const el = scrollRef.current
    const left = el.scrollHeight - el.clientHeight - el.scrollTop
    if (left < 1) followRef.current = true
    else if (el.scrollTop < lastTopRef.current) followRef.current = false
    else if (left < NEAR_BOTTOM) followRef.current = true
    lastTopRef.current = el.scrollTop
    setBehind(!followRef.current && left > NEAR_BOTTOM)
  }

  const toLatest = () => {
    const el = scrollRef.current
    followRef.current = true
    el.scrollTo({ top: el.scrollHeight, behavior: reducedMotion.matches ? 'auto' : 'smooth' })
  }

  return (
    <>
      <div className="thread" ref={scrollRef} onScroll={onScroll} tabIndex={0} role="region" aria-label="Conversation">
        <div className="messages" role="log" aria-busy={Boolean(messages.at(-1).pending)}>
          {messages.map((message, i) => (
            <Message
              key={keyOf(message)}
              message={message}
              arriving={!opened.has(keyOf(message))}
              onRegenerate={i === messages.length - 1 ? onRegenerate : undefined}
            />
          ))}
        </div>
      </div>
      <button
        type="button"
        className="to-latest icon-button glass regular"
        data-visible={behind}
        tabIndex={behind ? 0 : -1}
        aria-label="Go to the latest message"
        onClick={toLatest}
      >
        <ArrowDown />
      </button>
    </>
  )
}
