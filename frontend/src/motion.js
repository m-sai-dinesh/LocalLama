// The two springs of the app. tokens.css has the same ones sampled for CSS.
export const CONTROL = { type: 'spring', stiffness: 380, damping: 32 }
export const PANEL = { type: 'spring', stiffness: 260, damping: 30 }

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

/** Where a sheet can grow from: the boxes of an element and of the title in it. */
export const measureOrigin = (element) => ({
  box: element.getBoundingClientRect(),
  title: element.querySelector('[data-morph-title]')?.getBoundingClientRect(),
})
