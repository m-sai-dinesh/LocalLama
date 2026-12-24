import { useId } from 'react'
import { BEND_SCALE, canBend, fitLens } from '../lens.js'

const OPAQUE = '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1'

/** Makes the edge of a `.glass.clear` panel bend what lies behind it. See lens.js. */
export default function Lens() {
  const id = useId()
  if (!canBend) return null
  return (
    <svg className="lens" width="0" height="0" aria-hidden="true">
      <filter
        ref={fitLens}
        id={id}
        x="0"
        y="0"
        filterUnits="userSpaceOnUse"
        primitiveUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB"
      >
        {/* Blurring fades towards the border, where there is nothing left to mix in.
            Making it opaque again brings back the colour. */}
        <feGaussianBlur in="SourceGraphic" stdDeviation="16" />
        <feColorMatrix values={OPAQUE} result="frosted" />
        <feGaussianBlur in="SourceGraphic" stdDeviation="1.5" />
        <feColorMatrix values={OPAQUE} result="clear" />

        <feImage x="0" y="0" preserveAspectRatio="none" result="sides" />
        <feImage x="0" y="0" preserveAspectRatio="none" result="top" />
        <feImage x="0" preserveAspectRatio="none" result="bottom" />
        <feMerge result="map">
          <feMergeNode in="sides" />
          <feMergeNode in="top" />
          <feMergeNode in="bottom" />
        </feMerge>

        <feDisplacementMap in="clear" in2="map" scale={BEND_SCALE} xChannelSelector="R" yChannelSelector="G" result="bent" />
        <feColorMatrix in="map" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="edge" />
        <feComposite in="bent" in2="edge" operator="in" result="bent-edge" />
        <feMerge>
          <feMergeNode in="frosted" />
          <feMergeNode in="bent-edge" />
        </feMerge>
      </filter>
    </svg>
  )
}
