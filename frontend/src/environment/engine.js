import {
  COMPOSITE_FRAGMENT,
  MESH_FRAGMENT,
  MOTE_FRAGMENT,
  MOTE_VERTEX,
  SCREEN_VERTEX,
} from './shaders.js'

const MOTES = 2600
const MESH_SCALE = 12 // the mesh is drawn at a twelfth of the size
const STILL_TIME = 55 // where time starts, and the moment shown when nothing may move

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

/** The colours of the current theme, from tokens.css. */
const readColors = (theme) => {
  const style = getComputedStyle(document.documentElement)
  const token = (name) => rgb(style.getPropertyValue(name).trim())
  return {
    mesh1: token('--mesh-1'),
    mesh2: token('--mesh-2'),
    mesh3: token('--mesh-3'),
    mote: rgb(theme === 'dark' ? '#A9B8C5' : '#FFFFFF'),
    alarm: token('--accent'),
  }
}

const lerp = (a, b, k) => a + (b - a) * k

function compile(gl, vertex, fragment) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getShaderInfoLog(shader))
    }
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getProgramInfoLog(program))
  }
  const at = {}
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i)
    at[name.replace('[0]', '')] = gl.getUniformLocation(program, name)
  }
  return { program, at }
}

function vertexArray(gl, data) {
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
  return vao
}

/**
 * The living background. It keeps its state apart from the canvas, so the app can
 * talk to it at any time, also when WebGL is missing or switched off.
 */
function createEnvironment() {
  const anchors = {} // name -> element whose position the scene follows
  const options = { strength: 1, speed: 1, effects: true }
  const mix = { gather: 0, quiet: 0, glow: 0, depth: 0, fail: 0 }
  const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 }
  const ripples = Array.from({ length: 4 }, () => ({ x: 0, y: 0, age: 99, strength: 0 }))
  const layout = { input: [0, -0.8, 0.7, 0.1] }

  let activity = 'idle'
  let welcome = true
  let theme = 'dark'
  let colors = null
  let typingUntil = 0
  let recedeUntil = 0
  let livelyUntil = 0
  let time = STILL_TIME
  let nextRipple = 0

  let canvas, gl, scene
  let frame = 0
  let lastFrame = 0
  let lastDraw = 0
  let blank = false // a canvas is wiped when its size is set
  let slowness = 16
  let quality = 1
  let shown = 1
  let ticks = 0

  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  const isStill = () => still.matches || options.speed === 0
  const working = () => activity !== 'idle'

  // --- Layout

  const toWorld = (x, y) => {
    const { innerWidth: w, innerHeight: h } = window
    return [((x / w) * 2 - 1) * (w / h), 1 - (y / h) * 2]
  }

  const measure = () => {
    const unit = 2 / window.innerHeight
    const input = anchors.composer?.getBoundingClientRect()
    if (input?.width) {
      const [x, y] = toWorld(input.left + input.width / 2, input.top + input.height / 2)
      layout.input = [x, y, (input.width / 2) * unit, (input.height / 2) * unit]
    }
  }

  const resize = () => {
    if (!gl) return
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * lerp(0.7, 1, quality)
    canvas.width = Math.round(window.innerWidth * ratio)
    canvas.height = Math.round(window.innerHeight * ratio)
    blank = true
    const w = Math.max(1, Math.round(window.innerWidth / MESH_SCALE))
    const h = Math.max(1, Math.round(window.innerHeight / MESH_SCALE))
    gl.bindTexture(gl.TEXTURE_2D, scene.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    scene.meshSize = [w, h]
    measure()
    wake()
  }

  // --- Simulation

  const goals = () => ({
    gather: options.effects && performance.now() < typingUntil ? 1 : 0,
    quiet: welcome ? 0 : 1,
    glow: working() ? 1 : 0,
    depth: options.effects && performance.now() < recedeUntil ? 1 : 0,
    fail: 0,
  })

  // How quickly each value follows its goal, per second.
  const RATES = { gather: 2.2, quiet: 1.6, glow: 1.5, depth: 5, fail: 1.3 }

  const settle = (dt) => {
    const goal = goals()
    for (const key in mix) {
      mix[key] = dt === null ? goal[key] : lerp(mix[key], goal[key], 1 - Math.exp(-dt * RATES[key]))
      if (Math.abs(mix[key] - goal[key]) < 0.001) mix[key] = goal[key]
    }
    colors ??= readColors(theme)
    if (dt === null) return

    for (const ripple of ripples) ripple.age += dt
    const follow = 1 - Math.exp(-dt * 2.5)
    pointer.smoothX = lerp(pointer.smoothX, pointer.x, follow)
    pointer.smoothY = lerp(pointer.smoothY, pointer.y, follow)
    time += dt * options.speed * (1 + mix.glow * 0.8)
  }

  // --- Drawing

  const prepare = ({ program, at }, extra) => {
    gl.useProgram(program)
    const values = {
      uTime: time,
      uAspect: canvas.width / canvas.height,
      uStrength: options.strength,
      uPointer: [pointer.smoothX, pointer.smoothY],
      uInput: layout.input,
      uGather: mix.gather, uQuiet: mix.quiet, uGlow: mix.glow, uDepth: mix.depth, uFail: mix.fail,
      uMesh1: colors.mesh1, uMesh2: colors.mesh2, uMesh3: colors.mesh3,
      uMote: colors.mote, uAlarm: colors.alarm,
      ...extra,
    }
    for (const name in at) {
      if (name === 'uRipples') gl.uniform4fv(at[name], scene.ripples)
      else if (name === 'uMesh') gl.uniform1i(at[name], 0)
      else {
        const value = values[name]
        if (typeof value === 'number') gl.uniform1f(at[name], value)
        else gl[`uniform${value.length}fv`](at[name], value)
      }
    }
  }

  const draw = () => {
    ripples.forEach(({ x, y, age, strength }, i) => {
      const life = Math.max(0, 1 - age / 2.4)
      scene.ripples.set([x, y, 0.06 + age * 0.95 - age * age * 0.1, strength * life * life], i * 4)
    })

    gl.disable(gl.BLEND)
    gl.bindVertexArray(scene.empty)
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.framebuffer)
    gl.viewport(0, 0, ...scene.meshSize)
    prepare(scene.mesh)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    prepare(scene.composite, { uSeed: isStill() ? 0 : (ticks % 61) / 61 })
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(scene.points)
    // Points keep their size relative to a 900 px tall window, within reason.
    const scale = Math.min(1.25, Math.max(0.85, window.innerHeight / 900))
    prepare(scene.motes, { uSize: (canvas.height / window.innerHeight) * scale })
    gl.drawArrays(gl.POINTS, 0, Math.round(MOTES * shown))
  }

  const interval = (now) => {
    // The mesh drifts so slowly that 30 frames a second look the same as 60, and
    // the model needs the machine more than the scenery does.
    return now > livelyUntil ? 1000 / 30 : 1000 / 60
  }

  const tick = (now) => {
    frame = requestAnimationFrame(tick)
    const gap = now - lastFrame
    lastFrame = now
    if (gap < 250) slowness = lerp(slowness, gap, 0.03)
    // Struggling to keep up: draw fewer particles at a lower resolution.
    if (slowness > 27 && quality > 0.35) {
      quality = Math.max(0.35, quality * 0.8)
      slowness = 16
      resize()
    }
    // A few milliseconds of slack, or a 60 Hz screen would skip every other frame.
    if (!blank && now - lastDraw < interval(now) - 4) return
    blank = false
    const dt = Math.min(Math.max(now - lastDraw, 0) / 1000, 0.1)
    lastDraw = now
    ticks += 1
    if (ticks % 4 === 0) measure()
    settle(dt)
    // A small window needs fewer particles for the same effect.
    const room = Math.min(1, Math.max(0.5, (window.innerWidth * window.innerHeight) / 1_000_000))
    const goal = quality * room * (working() ? 0.65 : 1)
    shown = lerp(shown, goal, 1 - Math.exp(-dt * 1.5))
    draw()
  }

  /** Starts the loop, or draws a single frame when nothing may move. */
  const wake = () => {
    if (!gl || gl.isContextLost()) return
    cancelAnimationFrame(frame)
    if (document.hidden) return
    if (isStill()) {
      frame = requestAnimationFrame(() => {
        measure()
        settle(null)
        for (const ripple of ripples) ripple.strength = 0
        shown = 1
        draw()
      })
    } else {
      lastFrame = lastDraw = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  const build = () => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, name, value)
    const framebuffer = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)

    scene = {
      texture,
      framebuffer,
      ripples: new Float32Array(16),
      empty: gl.createVertexArray(),
      points: vertexArray(gl, Float32Array.from({ length: MOTES * 4 }, Math.random)),
      motes: compile(gl, MOTE_VERTEX, MOTE_FRAGMENT),
      mesh: compile(gl, SCREEN_VERTEX, MESH_FRAGMENT),
      composite: compile(gl, SCREEN_VERTEX, COMPOSITE_FRAGMENT),
    }
  }

  const onPointerMove = (event) => {
    if (event.pointerType === 'touch') return
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1
    pointer.y = 1 - (event.clientY / window.innerHeight) * 2
    if (!working()) livelyUntil = Math.max(livelyUntil, performance.now() + 300)
  }

  // --- What the app can do

  return {
    /** Draws on the canvas until the returned function is called. Calls onFail if it can't. */
    attach(element, onFail) {
      canvas = element
      gl = canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power',
      })
      if (!gl) {
        onFail()
        return () => {}
      }
      try {
        build()
      } catch (error) {
        console.warn('The animated background could not start.', error)
        gl = null
        onFail()
        return () => {}
      }

      const onLost = (event) => {
        event.preventDefault()
        cancelAnimationFrame(frame)
      }
      const onRestored = () => {
        build()
        resize()
      }
      const listeners = [
        [canvas, 'webglcontextlost', onLost],
        [canvas, 'webglcontextrestored', onRestored],
        [window, 'resize', resize],
        [window, 'pointermove', onPointerMove],
        [document, 'visibilitychange', wake],
        [still, 'change', wake],
      ]
      for (const [target, type, listener] of listeners) target.addEventListener(type, listener)
      quality = 1
      slowness = 16
      resize()
      return () => {
        cancelAnimationFrame(frame)
        for (const [target, type, listener] of listeners) target.removeEventListener(type, listener)
        gl = null
      }
    },

    /** A ref callback that ties part of the scene to an element. */
    anchor: (name) => (element) => {
      anchors[name] = element
      if (element && isStill()) wake()
    },

    configure(next) {
      Object.assign(options, next)
      resize()
    },

    setTheme(next) {
      theme = next
      colors = null // read again, at once, so the theme's circle opens onto its own mesh
      livelyUntil = performance.now() + 1000
      if (isStill()) wake()
    },

    setWelcome(next) {
      welcome = next
      livelyUntil = performance.now() + 2000
      if (isStill()) wake()
    },

    /** 'idle', 'loading', 'thinking' or 'generating' */
    setActivity(next) {
      activity = next
      if (isStill()) wake()
    },

    typing() {
      typingUntil = performance.now() + 1100
      livelyUntil = typingUntil + 600
    },

    /** The scene steps back while something opens in front of it. */
    recede() {
      recedeUntil = performance.now() + 260
      livelyUntil = performance.now() + 1400
    },

    /** Spreads outwards from the message box. */
    ripple(strength = 1) {
      if (!options.effects || isStill()) return
      const [x, y] = layout.input
      ripples[nextRipple] = { x, y, age: 0, strength }
      nextRipple = (nextRipple + 1) % ripples.length
      livelyUntil = performance.now() + 2400
    },

    fail() {
      if (options.effects && !isStill()) mix.fail = 1
    },
  }
}

export const environment = createEnvironment()
export const anchorComposer = environment.anchor('composer')
