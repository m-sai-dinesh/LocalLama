import { useId } from 'react'
import GlidingPill from './GlidingPill.jsx'

/** A row of choices with a pill that slides to the chosen one. */
export function Choices({ className = 'segmented', label, options, value, onChange }) {
  const name = useId()
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      <GlidingPill target="[data-chosen]" />
      {options.map((option) => (
        <label key={option.value} data-chosen={option.value === value || undefined}>
          <input
            type="radio"
            className="visually-hidden"
            name={name}
            checked={option.value === value}
            onChange={(event) => onChange(option.value, event.target.parentElement)}
          />
          {option.icon}
          {option.label}
        </label>
      ))}
    </div>
  )
}

export function Slider({ label, value, onChange, disabled, format = (v) => `${v}%` }) {
  return (
    <label className="row slider-row">
      <span>{label}</span>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={value}
        disabled={disabled}
        aria-valuetext={format(value)}
        style={{ '--fill': `${value}%` }}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{format(value)}</output>
    </label>
  )
}

export function Switch({ label, note, checked, onChange }) {
  return (
    <label className="row switch-row">
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}
