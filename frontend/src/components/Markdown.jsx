import { Check, Copy } from 'lucide-react'
import { memo, useMemo, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import { useCopy } from './useCopy.js'

function CodeBlock({ node, children }) {
  const ref = useRef(null)
  const [copied, copy] = useCopy()
  const classes = node.children[0]?.properties?.className ?? []
  const language = classes.find((name) => name.startsWith('language-'))?.slice(9)

  return (
    <figure className="code">
      <figcaption>
        <span>{language ?? 'text'}</span>
        <button type="button" className="code-copy" onClick={() => copy(ref.current.textContent)}>
          <span className="swap" data-on={copied}>
            <Copy />
            <Check />
          </span>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <pre ref={ref} tabIndex={0}>
        {children}
      </pre>
    </figure>
  )
}

const COMPONENTS = {
  pre: CodeBlock,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  // A remote image would tell its server about this chat, so show a link instead.
  img: ({ src, alt }) => (
    <a href={src} target="_blank" rel="noreferrer">
      {alt || 'Image'}
    </a>
  ),
  table: ({ children }) => (
    <div className="table" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
}
const REMARK = [remarkGfm]
// One highlighter for every block: making one reads the grammar of 37 languages.
let highlighter
const highlightOnce = () => (highlighter ??= rehypeHighlight())
const REHYPE = [highlightOnce]
// Ready before the first chat opens, so that opening it stays smooth.
;(window.requestIdleCallback ?? setTimeout)(highlightOnce)

const Block = memo(function Block({ text }) {
  return (
    <ReactMarkdown remarkPlugins={REMARK} rehypePlugins={REHYPE} components={COMPONENTS}>
      {text}
    </ReactMarkdown>
  )
})

/**
 * Splits a reply where a new top-level block starts. While a reply is being
 * written, only its last part then has to be read again.
 */
const split = (text) => {
  const blocks = ['']
  let fence = null
  let blank = false
  for (const line of text.split('\n')) {
    const mark = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
    // An indented line or a list item may belong to what came before.
    if (blank && !fence && line.trim() && !/^(\s|[-*+] |\d+[.)] )/.test(line)) blocks.push('')
    blocks[blocks.length - 1] += `${line}\n`
    if (mark) {
      if (!fence) fence = mark
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null
    }
    blank = !line.trim()
  }
  return blocks
}

export default function Markdown({ text, live }) {
  const blocks = useMemo(() => split(text), [text])
  return (
    <div className="markdown" data-live={live}>
      {blocks.map((block, i) => (
        <Block key={i} text={block} />
      ))}
    </div>
  )
}
