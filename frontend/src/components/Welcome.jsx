import { useEffect, useState } from 'react'

const MINUTE = 60_000

/** The current time, updated as each minute begins. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), MINUTE - (Date.now() % MINUTE))
    return () => clearTimeout(timer)
  }, [now])
  return now
}

const greet = (hour) => {
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function Welcome({ profile, hidden, onSetUp }) {
  const now = useNow()
  const name = profile.name.trim()
  const place = profile.place.trim()
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const day = now.toLocaleDateString([], { weekday: 'long' })

  return (
    <div className="welcome" aria-hidden={hidden}>
      <p className="greeting">
        {greet(now.getHours())}
        {name && `, ${name}`}. It’s {time} on {day}
        {place && ` in ${place}`}.{' '}
        {!name && !place && (
          <button type="button" className="text-button" onClick={(event) => onSetUp(event.currentTarget)}>
            Add your name and location
          </button>
        )}
      </p>
      <h1>What’s on your mind?</h1>
    </div>
  )
}
