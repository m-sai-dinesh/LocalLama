import { Download, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { deleteModel, downloadModel, loadModel, unloadModel } from '../api.js'
import { formatBytes, isCloud } from '../system.js'
import Dialog from './Dialog.jsx'

const describe = (model, loaded) => {
  if (isCloud(model.id)) return 'Runs on Ollama’s servers'
  if (loaded) return `In memory, using ${formatBytes(loaded.ram + loaded.vram)}`
  return 'Ready to load'
}

export default function Models({ ref, models, problem, system, onModels, onSystemChange, onOpenChange }) {
  const [working, setWorking] = useState(null) // the model being loaded, unloaded or deleted
  const [deleting, setDeleting] = useState(null) // the model waiting for confirmation
  const [error, setError] = useState(null)
  const [name, setName] = useState('')
  const [download, setDownload] = useState(null) // { name, status, share }
  const stopRef = useRef(null)

  const run = async (id, action) => {
    setWorking(id)
    setError(null)
    try {
      await action(id)
    } catch (problem_) {
      setError(problem_.message)
    }
    setWorking(null)
    onSystemChange()
  }

  const remove = (id) =>
    run(id, async () => {
      onModels(await deleteModel(id))
      setDeleting(null)
    })

  const startDownload = async (event) => {
    event.preventDefault()
    const wanted = name.trim()
    const stop = new AbortController()
    stopRef.current = stop
    setError(null)
    setDownload({ name: wanted, status: 'Starting', share: null })
    try {
      for await (const { status, completed, total, done } of downloadModel(wanted, stop.signal)) {
        if (done) onModels(done)
        else setDownload({ name: wanted, status, share: total ? (completed ?? 0) / total : null })
      }
      setName('')
    } catch (problem_) {
      if (!stop.signal.aborted) setError(problem_.message)
    }
    setDownload(null)
  }

  return (
    <Dialog
      ref={ref}
      title="Models"
      onClose={() => {
        setDeleting(null)
        setError(null)
        onOpenChange(false)
      }}
    >
      <ul className="rows">
        {models.map((model) => {
          const loaded = system?.loaded.find((other) => other.id === model.id)
          const busy = working === model.id
          return (
            <li key={model.id} className="row model-row" aria-busy={busy}>
              {deleting === model.id ? (
                <>
                  <span>
                    <strong>Delete {model.name}?</strong>
                    <small>You would have to download it again.</small>
                  </span>
                  <button type="button" className="button" autoFocus disabled={busy} onClick={() => setDeleting(null)}>
                    Keep
                  </button>
                  <button type="button" className="button danger" disabled={busy} onClick={() => remove(model.id)}>
                    {busy ? 'Deleting…' : 'Delete'}
                  </button>
                </>
              ) : (
                <>
                  <span>
                    <strong>{model.name}</strong>
                    <small data-loaded={Boolean(loaded)}>{describe(model, loaded)}</small>
                  </span>
                  {!isCloud(model.id) && (
                    <button
                      type="button"
                      className="button"
                      disabled={working !== null}
                      onClick={() => run(model.id, loaded ? unloadModel : loadModel)}
                    >
                      {busy ? (loaded ? 'Unloading…' : 'Loading…') : loaded ? 'Unload' : 'Load'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-button small"
                    aria-label={`Delete ${model.name}`}
                    disabled={working !== null}
                    onClick={() => setDeleting(model.id)}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </li>
          )
        })}
        {models.length === 0 && <li className="row empty">{problem ?? 'No models yet. Download one below.'}</li>}
      </ul>
      <p className="note">Your model loads when you type the first letter of a message. It then stays in memory until you unload it.</p>

      <h3>Download a model</h3>
      {download ? (
        <div className="download" role="status">
          <span className="download-name">
            <strong>{download.name}</strong>
            <small>{download.status}</small>
          </span>
          {download.share !== null && <span className="figure">{Math.round(download.share * 100)}%</span>}
          <button type="button" className="button" onClick={() => stopRef.current.abort()}>
            Stop
          </button>
          <progress className="meter live" aria-label="Download progress" value={download.share ?? undefined} />
        </div>
      ) : (
        <form className="field" onSubmit={startDownload}>
          <input
            value={name}
            placeholder="Model name, such as llama3.2:1b"
            aria-label="Model name"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="button primary" disabled={!name.trim()}>
            <Download />
            Download
          </button>
        </form>
      )}
      <p className="note">
        Find names in the{' '}
        <a href="https://ollama.com/library" target="_blank" rel="noreferrer">
          Ollama library
        </a>
        . If you stop a download, starting it again carries on from there.
      </p>
      {error && (
        <p className="note problem" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
