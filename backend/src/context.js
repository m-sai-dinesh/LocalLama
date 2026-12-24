// Keeps what we send to the model small enough for a local machine.

const readLimit = (name, fallback) => Number(process.env[name]) || fallback

/** Everything the model holds at once: instructions, conversation and its reply. */
export const CONTEXT_TOKENS = readLimit('CONTEXT_TOKENS', 4096)
/** The part of that kept free for the reply. */
export const RESPONSE_TOKENS = readLimit('RESPONSE_TOKENS', 1024)

const SYSTEM = {
  role: 'system',
  content:
    'You are a helpful assistant. Format replies in Markdown where it helps, and put code in fenced blocks that name the language.',
}

const LETTERS_PER_TOKEN = 5
const TOKENS_PER_MESSAGE = 5

// Ollama has no tokenizer endpoint, so estimate, and err on the high side.
// Words cost little; digits, symbols and non-Latin letters cost about one token
// each, so code and other scripts fill the context much faster than prose.
export const estimateTokens = (text) => {
  let tokens = TOKENS_PER_MESSAGE
  for (const [part] of text.matchAll(/[a-z]+|[^\sa-z]|\n/giu)) {
    tokens += /^[a-z]/i.test(part) ? Math.ceil(part.length / LETTERS_PER_TOKEN) : part.length
  }
  return tokens
}

export const PROMPT_TOKENS = CONTEXT_TOKENS - RESPONSE_TOKENS - estimateTokens(SYSTEM.content)

export const fitsContext = (text) => estimateTokens(text) <= PROMPT_TOKENS

/** Roughly how many characters of this particular text would fit. */
export const fittingLength = (text) =>
  Math.floor((text.length * PROMPT_TOKENS) / estimateTokens(text) / 100) * 100

// Ollama reuses what it has already read as long as the start of the prompt stays
// the same. Dropping one old turn per message would change the start every time,
// and rereading a full context takes many seconds on a CPU. So when space runs
// out, make plenty of it at once.
const TRIM_TO = PROMPT_TOKENS / 2

// Small models copy themselves: once the same sentence stands in the chat twice, they
// go on giving it as the answer to anything. So a turn whose reply repeats an earlier
// one is left out. Short answers such as "Yes." repeat for good reason, and a longer
// question may hold something that is needed later, such as code.
const SHORT_REPLY = 20
const LONG_QUESTION = 200

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const withoutRepeats = (turns) => {
  const seen = new Set()
  return turns.filter(({ query, response }) => {
    if (!response || response.text.length < SHORT_REPLY) return true
    const reply = plain(response.text)
    if (seen.has(reply) && query.text.length <= LONG_QUESTION) return false
    seen.add(reply)
    return true
  })
}

/**
 * Builds the messages for the model, leaving out the oldest turns when the chat
 * outgrows the context, and turns that would make it repeat itself. The newest turn
 * is always included.
 *
 * It replays the chat from the start, so the cut stays in the same place from one
 * message to the next until space runs out again.
 *
 * @param {{ query: { text: string }, response?: { text: string } }[]} allTurns oldest first
 */
export function buildContext(allTurns) {
  const turns = withoutRepeats(allTurns)
  const costs = turns.map(({ query, response }) => ({
    query: estimateTokens(query.text),
    response: response ? estimateTokens(response.text) : 0,
  }))
  let first = 0
  let used = 0

  costs.forEach((cost, i) => {
    used += cost.query
    if (used > PROMPT_TOKENS) {
      while (first < i && used > TRIM_TO) {
        used -= costs[first].query + costs[first].response
        first += 1
      }
    }
    used += cost.response
  })

  return [
    SYSTEM,
    ...turns.slice(first).flatMap(({ query, response }) => [
      { role: 'user', content: query.text },
      ...(response ? [{ role: 'assistant', content: response.text }] : []),
    ]),
  ]
}
