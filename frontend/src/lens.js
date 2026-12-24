// Clear glass, like that of iOS: frosted in the middle, while its rounded edge
// bends what lies behind it. An SVG filter does the bending. It follows a map in
// which red and green say how far to look aside, and blue how much of the bent
// picture to show in place of the frosted one.

const EDGE = 26 // px over which the glass curves
const BEND = 46 // px that the outermost line looks inwards

/** Only Chromium can use an SVG filter as a backdrop. Elsewhere the glass is just frosted. */
export const canBend = Boolean(navigator.userAgentData?.brands.some(({ brand }) => brand === 'Chromium'))

/** Draws part of the map. `depthAt` gives the distance to the top or bottom edge for a row. */
const drawMap = (width, height, radius, outwards, depthAt) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  const image = context.createImageData(width, height)
  for (let row = 0; row < height; row++) {
    const y = depthAt(row)
    for (let column = 0; column < width; column++) {
      const x = Math.min(column + 0.5, width - column - 0.5)
      const side = column < width / 2 ? -1 : 1
      // The distance to the edge, and the direction that points straight out of it
      let depth = Math.min(x, y)
      let outX = x <= y ? side : 0
      let outY = x <= y ? 0 : outwards
      if (x < radius && y < radius) {
        const fromCorner = Math.hypot(radius - x, radius - y)
        depth = radius - fromCorner
        outX = (side * (radius - x)) / fromCorner
        outY = (outwards * (radius - y)) / fromCorner
      }
      // A quarter circle in section: flat inside, ever steeper towards the edge
      const inside = Math.min(1, Math.max(0, depth / EDGE))
      const bend = 1 - Math.sqrt(1 - (1 - inside) ** 2)
      const shown = 1 - inside * inside * (3 - 2 * inside)
      const at = (row * width + column) * 4
      image.data[at] = 127.5 - 127.5 * outX * bend
      image.data[at + 1] = 127.5 - 127.5 * outY * bend
      image.data[at + 2] = 255 * shown
      image.data[at + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

/** How far the filter reaches aside for a map value of 0 or 1. */
export const BEND_SCALE = BEND * 2

/**
 * A ref callback for the filter of a panel, which keeps it in the panel's shape.
 * The map is in three parts, so when only the height changes, as it does on a
 * spring, nothing has to be drawn again.
 */
export const fitLens = (filter) => {
  const panel = filter.closest('.glass')
  const [sides, top, bottom] = filter.querySelectorAll('feImage')
  let drawn = ''

  const fit = () => {
    const { offsetWidth: width, offsetHeight: height } = panel
    if (!width || !height) return // a closed dialog
    const style = getComputedStyle(panel)
    // A panel whose corners move while it opens says where they come to rest.
    const resting = parseFloat(style.getPropertyValue('--lens-radius'))
    const radii = resting
      ? [resting, resting]
      : [style.borderTopLeftRadius, style.borderBottomLeftRadius].map(parseFloat)
    const caps = radii.map((radius) => Math.ceil(Math.max(radius, EDGE)))
    const shape = `${width} ${radii}`
    if (shape !== drawn) {
      drawn = shape
      sides.setAttribute('href', drawMap(width, 1, 0, 0, () => Infinity))
      top.setAttribute('href', drawMap(width, caps[0], radii[0], -1, (row) => row + 0.5))
      bottom.setAttribute('href', drawMap(width, caps[1], radii[1], 1, (row) => caps[1] - row - 0.5))
      for (const part of [filter, sides, top, bottom]) part.setAttribute('width', width)
      top.setAttribute('height', caps[0])
      bottom.setAttribute('height', caps[1])
    }
    filter.setAttribute('height', height)
    sides.setAttribute('height', height)
    bottom.setAttribute('y', height - caps[1])
  }

  const observer = new ResizeObserver(fit)
  observer.observe(panel, { box: 'border-box' })
  panel.style.setProperty('--lens', `url(#${filter.id})`)
  panel.dataset.lens = ''
  return () => {
    observer.disconnect()
    panel.style.removeProperty('--lens')
    delete panel.dataset.lens
  }
}
