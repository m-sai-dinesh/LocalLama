import { Gauge } from 'lucide-react'
import { useState } from 'react'
import { formatBytes, isCloud } from '../system.js'
import { Light } from './Glass.jsx'

const WIDTH = 296
const HEIGHT = 40
const MIN_SPAN = 30_000 // ms; a graph starts here and grows to two minutes
const INSET = 5 // room for the marker at the end

const percent = (share) => `${Math.round(share * 100)}%`

/** One reading over time, from 0 to 100%. Point at it to read off a moment. */
function Graph({ label, detail, readings }) {
  const [picked, setPicked] = useState(null)
  const known = readings.filter((reading) => reading.value !== null)
  const latest = known.at(-1)
  if (!latest) return null

  const span = Math.max(MIN_SPAN, latest.at - known[0].at)
  const x = ({ at }) => WIDTH - INSET - ((latest.at - at) / span) * (WIDTH - INSET * 2)
  const y = ({ value }) => HEIGHT - INSET - value * (HEIGHT - INSET * 2)
  const line = known.map((r, i) => `${i ? 'L' : 'M'}${x(r).toFixed(1)} ${y(r).toFixed(1)}`).join('')
  const current = known.includes(picked) ? picked : latest
  const secondsAgo = Math.round((latest.at - current.at) / 1000)

  const pick = (event) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const at = ((event.clientX - left) / width) * WIDTH
    setPicked(known.reduce((best, r) => (Math.abs(x(r) - at) < Math.abs(x(best) - at) ? r : best)))
  }

  return (
    <div className="reading">
      <div className="reading-head">
        <span>
          {label}
          <small>{current === latest ? detail : `${secondsAgo} seconds ago`}</small>
        </span>
        <span className="figure">{percent(current.value)}</span>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${label} over the last ${Math.round(span / 1000)} seconds, now ${percent(latest.value)}`}
        onPointerMove={pick}
        onPointerLeave={() => setPicked(null)}
      >
        <line className="graph-base" x1="0" x2={WIDTH} y1={HEIGHT - INSET} y2={HEIGHT - INSET} />
        {known.length > 1 && (
          <>
            <path className="graph-area" d={`${line}V${HEIGHT - INSET}H${x(known[0]).toFixed(1)}Z`} />
            <path className="graph-line" d={line} />
          </>
        )}
        {current !== latest && <line className="graph-cursor" x1={x(current)} x2={x(current)} y1="0" y2={HEIGHT} />}
        <circle className="graph-dot" cx={x(current)} cy={y(current)} r="4.5" />
      </svg>
    </div>
  )
}

const describeDevice = ({ ram, vram }) => {
  if (vram === 0) return 'On the CPU'
  if (ram === 0) return 'On the GPU'
  return `${percent(vram / (ram + vram))} on the GPU, the rest on the CPU`
}

/**
 * What the computer and the model are doing. Every number is measured by the
 * backend or by Ollama; what isn't known isn't shown.
 */
export default function SystemMonitor({ popover, system, history, activity, modelId, stats }) {
  const { open, setOpen, rootRef, buttonRef } = popover
  const loaded = system?.loaded.find((model) => model.id === modelId)
  const cloud = isCloud(modelId)
  const contextUsed = stats?.promptTokens && stats.promptTokens + stats.replyTokens
  const speed = stats && stats.tokensPerSecond.toFixed(1)

  let modelState = 'Not in memory'
  if (activity === 'loading') modelState = 'Loading into memory'
  else if (cloud) modelState = 'On Ollama’s servers'
  else if (loaded) modelState = describeDevice(loaded)
  else if (system && !system.ollama) modelState = 'Ollama isn’t running'

  return (
    <div className="monitor" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className="pill glass regular"
        aria-expanded={open}
        aria-controls="monitor"
        aria-label="System monitor"
        data-tip={open ? undefined : 'System monitor'}
        onClick={() => setOpen(!open)}
      >
        <Light />
        <Gauge />
        {speed && <span className="number">{speed} tok/s</span>}
      </button>

      <section id="monitor" className="panel glass thick" data-open={open} aria-label="System monitor">
        <Light />
        <div className="panel-scroll">
        {!system && <p className="panel-note">The backend isn’t answering, so there are no readings.</p>}
        {system && (
          <>
            {modelId && (
              <div className="model-head">
                <strong>{modelId}</strong>
                <span>{modelState}</span>
              </div>
            )}
            {speed && (
              <p className="speed">
                <span className="figure">{speed}</span> tokens per second in the last reply
              </p>
            )}
            <dl className="facts">
              {loaded && (
                <div>
                  <dt>Model memory</dt>
                  <dd>
                    {formatBytes(loaded.ram)} RAM, {formatBytes(loaded.vram)} VRAM
                  </dd>
                </div>
              )}
              {modelId && (
                <div>
                  <dt>Works offline</dt>
                  <dd>{cloud ? 'No' : 'Yes'}</dd>
                </div>
              )}
            </dl>
            {contextUsed > 0 && (
              <div className="reading">
                <div className="reading-head">
                  <span>Context in this chat</span>
                  <span>
                    {contextUsed.toLocaleString()} of {system.contextTokens.toLocaleString()} tokens
                  </span>
                </div>
                <meter className="meter" aria-label="Context used" value={contextUsed} max={system.contextTokens} />
              </div>
            )}
            <Graph
              label="CPU"
              readings={history.map(({ at, cpu }) => ({ at, value: cpu }))}
            />
            <Graph
              label="Memory"
              detail={`${formatBytes(system.memory.used)} of ${formatBytes(system.memory.total)}`}
              readings={history.map(({ at, memory }) => ({ at, value: memory }))}
            />
          </>
        )}
        </div>
      </section>
    </div>
  )
}
