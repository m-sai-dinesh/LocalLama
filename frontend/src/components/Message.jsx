import { Check, Copy, RefreshCw } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import Markdown from './Markdown.jsx'
import { useCopy } from './useCopy.js'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const STEP = 32 // ms; reading Markdown on every frame would take time from the model

/**
 * Models send text in uneven bursts. This lets it out a little at a time, so it
 * flows. Text that was there from the start shows right away.
 */
function useFlowingText(text) {
  const [shown, setShown] = useState(text.length)

  useEffect(() => {
    if (shown >= text.length) return
    const timer = setTimeout(() => {
      const left = text.length - shown
      setShown(reducedMotion.matches ? text.length : shown + Math.ceil(left / 7))
    }, STEP)
    return () => clearTimeout(timer)
  }, [shown, text])

  // Never cut an emoji in half.
  const end = /[\uD800-\uDBFF]/.test(text[shown - 1] ?? '') ? shown - 1 : shown
  return [text.slice(0, end), shown < text.length]
}

function CopyButton({ text }) {
  const [copied, copy] = useCopy()
  return (
    <button
      type="button"
      className="icon-button small"
      aria-label={copied ? 'Copied' : 'Copy message'}
      data-tip="Copy"
      onClick={() => copy(text)}
    >
      <span className="swap" data-on={copied}>
        <Copy />
        <Check />
      </span>
    </button>
  )
}

function Waiting({ phase, modelId }) {
  return (
    <p className="waiting" role="status">
      <span className="waiting-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {phase === 'loading' ? `Loading ${modelId} into memory` : 'Thinking'}
    </p>
  )
}

function Message({ message, arriving, onRegenerate }) {
  const { role, text, pending, modelId, stats } = message
  const [flowing, isFlowing] = useFlowingText(text)

  if (role === 'user') {
    return (
      <article className="message user" data-arriving={arriving}>
        <h2 className="visually-hidden">You</h2>
        <div className="bubble">{text}</div>
        <div className="actions">
          <CopyButton text={text} />
        </div>
      </article>
    )
  }

  const writing = pending || isFlowing
  return (
    <article className="message assistant" data-arriving={arriving}>
      <h2 className="visually-hidden">Reply</h2>
      {flowing ? <Markdown text={flowing} live={writing} /> : <Waiting phase={message.phase} modelId={modelId} />}
      {!writing && (
        <div className="actions" data-pinned={Boolean(onRegenerate)}>
          <CopyButton text={text} />
          {onRegenerate && (
            <button
              type="button"
              className="icon-button small"
              aria-label="Write this reply again"
              data-tip="Write again"
              onClick={onRegenerate}
            >
              <RefreshCw />
            </button>
          )}
          <span className="message-details">
            {modelId}
            {stats && `, ${stats.tokensPerSecond.toFixed(1)} tokens per second`}
          </span>
        </div>
      )}
    </article>
  )
}

// Only the reply being written needs to render again.
export default memo(Message)
