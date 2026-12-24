import { Light } from './Glass.jsx'

/** A sun that turns into a moon: the disc grows while a shadow slides across it. */
export default function ThemeToggle({ theme, onChoose }) {
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="icon-button glass regular theme-toggle"
      aria-label={`Switch to ${next} mode`}
      data-tip={next === 'light' ? 'Light mode' : 'Dark mode'}
      onClick={(event) => onChoose(next, event.currentTarget)}
    >
      <Light />
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
        <mask id="moon-shadow">
          <rect width="24" height="24" fill="#fff" />
          <circle className="moon-shadow" cx="17" cy="7.5" r="7" fill="#000" stroke="none" />
        </mask>
        <circle className="sun-disc" cx="12" cy="12" r="8.5" fill="currentColor" stroke="none" mask="url(#moon-shadow)" />
        <path
          className="sun-rays"
          d="M12 2v1.8M12 20.2V22M2 12h1.8M20.2 12H22M4.9 4.9l1.3 1.3M17.8 17.8l1.3 1.3M19.1 4.9l-1.3 1.3M6.2 17.8l-1.3 1.3"
        />
      </svg>
    </button>
  )
}
