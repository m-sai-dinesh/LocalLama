import { useEffect, useState } from 'react'
import { readJson, write } from './storage.js'

const STORAGE_KEY = 'localbot-profile'
// `followPlace` is on when the browser found the place, so it is kept up to date.
const EMPTY = { name: '', place: '', followPlace: false }

const readSaved = () => ({ ...EMPTY, ...readJson(STORAGE_KEY) })

/** The person's name and place, saved in this browser only. */
export function useProfile() {
  const [profile, setProfile] = useState(readSaved)

  useEffect(() => write(STORAGE_KEY, profile), [profile])

  // Look the place up again on each visit, if that is how it was set.
  useEffect(() => {
    if (!readSaved().followPlace) return
    findPlace().then(
      (place) => setProfile((p) => (p.followPlace ? { ...p, place } : p)),
      () => {}, // keep the last known place
    )
  }, [])

  const update = (change) => setProfile((p) => ({ ...p, ...change }))
  return [profile, update]
}

const getPosition = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This browser can’t share its location. Type it instead.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      ({ code, PERMISSION_DENIED }) =>
        reject(
          new Error(
            code === PERMISSION_DENIED
              ? 'Location access is blocked. Allow it in your browser and Windows settings, or type it instead.'
              : 'Your location couldn’t be found. Type it instead.',
          ),
        ),
      { timeout: 15_000, maximumAge: 600_000 },
    )
  })

/** The name of the city the browser is in. */
export async function findPlace() {
  const { coords } = await getPosition()
  const query = new URLSearchParams({
    // Two decimals is about 1 km: enough for a city, and no more than needed.
    latitude: coords.latitude.toFixed(2),
    longitude: coords.longitude.toFixed(2),
    localityLanguage: navigator.language.split('-')[0],
  })
  let found
  try {
    const response = await fetch(`https://api-bdc.io/data/reverse-geocode-client?${query}`)
    if (!response.ok) throw new Error(response.status)
    found = await response.json()
  } catch {
    throw new Error('The city name couldn’t be looked up. Try again, or type it instead.')
  }
  const place = found.city || found.locality || found.principalSubdivision || found.countryName
  if (!place) throw new Error('No city was found for your location. Type it instead.')
  return place
}
