import { useEffect, useRef, useState } from 'react'
import { environment } from './engine.js'

/** The background canvas. Without WebGL, the page's own gradients show instead. */
export default function Environment({ theme, appearance }) {
  const canvasRef = useRef(null)
  const [failed, setFailed] = useState(false)
  const visible = appearance.intensity > 0 && !failed

  useEffect(() => environment.setTheme(theme), [theme])

  useEffect(() => {
    if (visible) return environment.attach(canvasRef.current, () => setFailed(true))
  }, [visible])

  useEffect(() => {
    const { intensity, speed, effects } = appearance
    environment.configure({
      strength: intensity / 70,
      speed: speed / 50,
      effects,
    })
  }, [appearance])

  return visible && <canvas ref={canvasRef} className="environment" aria-hidden="true" />
}
