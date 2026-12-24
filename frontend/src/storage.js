// Preferences live in this browser. If storage is blocked, they last until reload.

export const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

export const readText = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Saves text as it is and anything else as JSON. `null` removes the entry. */
export const write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  } catch {
    // Storage is blocked.
  }
}
