import { LocateFixed } from 'lucide-react'
import { useRef, useState } from 'react'
import { findPlace } from '../profile.js'
import { Choices, Slider, Switch } from './Controls.jsx'
import Dialog from './Dialog.jsx'

const TABS = [
  { value: 'general', label: 'General' },
  { value: 'appearance', label: 'Appearance' },
]

/** A small window in the colours of a theme, whichever theme is on. */
const Preview = ({ theme }) => (
  <span className="preview" data-preview={theme} aria-hidden="true">
    <i />
    <b />
  </span>
)

const THEMES = [
  {
    value: 'system',
    label: 'System',
    icon: (
      <span className="preview-pair">
        <Preview theme="light" />
        <Preview theme="dark" />
      </span>
    ),
  },
  { value: 'light', label: 'Light', icon: <Preview theme="light" /> },
  { value: 'dark', label: 'Dark', icon: <Preview theme="dark" /> },
]

function General({ profile, onChange, onClear, onDone }) {
  const [finding, setFinding] = useState(false)
  const [placeProblem, setPlaceProblem] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [clearProblem, setClearProblem] = useState(null)
  const searchRef = useRef(0)

  const stopFinding = () => {
    searchRef.current += 1 // a search still running is ignored when it ends
    setFinding(false)
    setPlaceProblem(null)
  }

  const useCurrentPlace = async () => {
    const search = ++searchRef.current
    setFinding(true)
    setPlaceProblem(null)
    try {
      const place = await findPlace()
      if (search === searchRef.current) onChange({ place, followPlace: true })
    } catch (error) {
      if (search === searchRef.current) setPlaceProblem(error.message)
    }
    if (search === searchRef.current) setFinding(false)
  }

  const clear = async () => {
    setClearing(true)
    setClearProblem(null)
    try {
      await onClear()
      setConfirming(false)
      onDone()
    } catch (error) {
      setClearProblem(`Nothing was cleared. ${error.message}`)
    }
    setClearing(false)
  }

  return (
    <>
      <div className="rows">
        <label className="row">
          <span>Name</span>
          <input
            value={profile.name}
            maxLength={40}
            placeholder="Your name"
            autoComplete="given-name"
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
        <label className="row">
          <span>Location</span>
          <input
            value={profile.place}
            maxLength={60}
            placeholder="Your city"
            autoComplete="off"
            onChange={(event) => {
              stopFinding()
              onChange({ place: event.target.value, followPlace: false })
            }}
          />
        </label>
      </div>
      <button type="button" className="button find-place" disabled={finding} onClick={useCurrentPlace}>
        <LocateFixed />
        {finding ? 'Finding your location…' : 'Use current location'}
      </button>
      <p className={placeProblem ? 'note problem' : 'note'} role="status">
        {placeProblem ??
          'Using your current location sends your approximate position to BigDataCloud to get the city name, each time you open LocalLama.'}
      </p>

      <div className="rows apart">
        {confirming ? (
          <div key="confirm" className="row confirm" role="group" aria-label="Clear all chats">
            <span>
              Clear all chats?
              <small>This can’t be undone.</small>
            </span>
            <button type="button" className="button" autoFocus disabled={clearing} onClick={() => setConfirming(false)}>
              Keep
            </button>
            <button type="button" className="button danger" disabled={clearing} onClick={clear}>
              {clearing ? 'Clearing…' : 'Clear chats'}
            </button>
          </div>
        ) : (
          <div key="ask" className="row">
            <span>
              Clear all chats
              <small>Deletes every chat. Your name and location stay.</small>
            </span>
            <button type="button" className="button danger" onClick={() => setConfirming(true)}>
              Clear
            </button>
          </div>
        )}
      </div>
      {clearProblem && (
        <p className="note problem" role="alert">
          {clearProblem}
        </p>
      )}
    </>
  )
}

function Appearance({ theme, appearance, onChange }) {
  const { intensity, speed, effects } = appearance
  return (
    <>
      <Choices className="themes" label="Theme" options={THEMES} value={theme.choice} onChange={theme.choose} />
      <div className="rows">
        <Slider
          label="Background"
          value={intensity}
          format={(value) => (value === 0 ? 'Still' : `${value}%`)}
          onChange={(value) => onChange({ intensity: value })}
        />
        <Slider
          label="Speed"
          value={speed}
          disabled={intensity === 0}
          format={(value) => (value === 0 ? 'Still' : `${value}%`)}
          onChange={(value) => onChange({ speed: value })}
        />
      </div>
      <div className="rows apart">
        <Switch
          label="Visual effects"
          note="Blurred glass, ripples and reactions to the model"
          checked={effects}
          onChange={(value) => onChange({ effects: value })}
        />
      </div>
    </>
  )
}

export default function Settings({ ref, profile, onProfile, theme, appearance, onAppearance, onClear }) {
  const [tab, setTab] = useState('general')
  const [visit, setVisit] = useState(0) // a new key per visit drops half-done confirmations

  return (
    <Dialog ref={ref} title="Settings" onClose={() => setVisit((n) => n + 1)}>
      <Choices label="Section" options={TABS} value={tab} onChange={setTab} />
      <div key={tab} className="tab">
        {tab === 'general' ? (
          <General key={visit} profile={profile} onChange={onProfile} onClear={onClear} onDone={() => ref.current.close()} />
        ) : (
          <Appearance theme={theme} appearance={appearance} onChange={onAppearance} />
        )}
      </div>
    </Dialog>
  )
}
