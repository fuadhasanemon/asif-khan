/**
 * The /ask background: symbols of political science and public policy fall like
 * rain, give way to the pointer and come to rest on the message box. One canvas,
 * no library. Without motion it draws a single still picture.
 */
type Drop = { icon: number; colour: number; x: number; y: number; size: number; vx: number; vy: number; tilt: number; spin: number; rest: number; slot: number; free: number }
type Places = { stage: HTMLElement | null; box: HTMLElement | null }
type Options = { canvas: HTMLCanvasElement; places: () => Places; still: boolean }
export type Rain = {
  /** Throws everything in the air. */
  toss: () => void
  /** Call when the stage or the message box appears, moves or goes away. */
  refresh: () => void
  stop: () => void
}

/** Line drawings on a 24 by 24 grid. */
const ICONS = [
  /* scales */ "M12 4v16M8 20h8M5 7h14M5 7l-3 7a3 3 0 0 0 6 0ZM19 7l-3 7a3 3 0 0 0 6 0Z",
  /* parliament */ "M3 20.5h18M5 17.5h14M7 17.5v-6M10.3 17.5v-6M13.7 17.5v-6M17 17.5v-6M5 11.5h14M7 11.5a5 5 0 0 1 10 0M12 6.5V3",
  /* ballot box */ "M3.5 12h17v8.5h-17ZM8 12V3.5h8V12M10 7.4l1.5 1.5L14.2 6",
  /* gavel */ "M14 3.5l6.5 6.5M8 9.5l6.5 6.5M15.5 5l-6 6M19 8.5l-6 6M11 13l-7.5 7.5M13.5 20.5H21",
  /* globe */ "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18ZM3 12h18M12 3c-5 5-5 13 0 18c5-5 5-13 0-18Z",
  /* megaphone */ "M4 9.5v5h3l9 4.5V5L7 9.5ZM19.5 9.5a4 4 0 0 1 0 5M8 14.8l1.4 5.7h2.6l-1.2-4.2",
  /* flag */ "M6 21V4M6 5c4-2.5 7 2 12 0v9c-5 2-8-2.5-12 0",
  /* policy paper */ "M6 3h8.5L19 7.5V21H6ZM14.5 3v4.5H19M9 12h7M9 15h7M9 18h4",
  /* ballot */ "M5 3.5h14v17H5ZM8.5 12l2.5 2.5l4.5-5",
  /* figures */ "M3.5 20.5h17M7 20.5v-6M12 20.5v-11M17 20.5V5",
  /* citizens */ "M9 11a3 3 0 1 0 0-6a3 3 0 1 0 0 6ZM3.5 19.5a5.5 5.5 0 0 1 11 0M15.5 5.2a3 3 0 0 1 0 5.6M17 14.2a5.5 5.5 0 0 1 3.5 5.3",
  /* lectern */ "M5 8.5h14l-2 4H7ZM9.5 12.5l.8 8h3.4l.8-8M12 8.5V4h2.5",
]
/** Width of one resting place on the message box. */
const SLOT = 38
/** Beside a conversation, rain falls only in the margins. */
const MARGIN_FROM = 1000
const HALF_COLUMN = 420

const rnd = Math.random

export function startRain({ canvas, places, still }: Options): Rain {
  const g = canvas.getContext("2d")
  if (!g) return { toss: () => {}, refresh: () => {}, stop: () => {} }
  const icons = ICONS.map((d) => new Path2D(d))
  let w = 0
  let h = 0
  let colours: string[] = []
  let stage: { x: number; bottom: number; eyesY: number } | null = null
  let box: { left: number; right: number; top: number } | null = null
  let slots: boolean[] = []
  let eyes: SVGElement | null = null
  const gaze = { x: 0, y: 0 }
  /** When the pointer last moved: after a while the eyes find something else to follow. */
  let moved = -1e4
  const drops: Drop[] = []
  const pointer = { x: -1e4, y: -1e4, dx: 0, dy: 0 }
  let wind = 0
  let last = performance.now()
  let frame = 0
  let visible = true

  function fresh(d: Partial<Drop>, y = -40 - rnd() * 160): Drop {
    return Object.assign(d, {
      // The next picture is always another one, so the page never repeats itself side by side.
      icon: ((d.icon ?? Math.floor(rnd() * ICONS.length)) + 5) % ICONS.length,
      colour: Math.floor(rnd() * 3),
      x: rnd() * w,
      y,
      size: 17 + rnd() ** 1.6 * 21,
      vx: 0,
      vy: 0,
      tilt: (rnd() - 0.5) * 0.7,
      spin: (rnd() - 0.5) * 0.008,
      rest: 0,
      slot: 0,
      free: 0,
    })
  }

  function measure() {
    const area = canvas.getBoundingClientRect()
    const density = Math.min(2, devicePixelRatio || 1)
    w = area.width
    h = area.height
    canvas.width = Math.round(w * density)
    canvas.height = Math.round(h * density)
    g!.setTransform(density, 0, 0, density, 0, 0)
    const css = getComputedStyle(canvas)
    colours = [1, 2, 3].map((n) => css.getPropertyValue(`--ask-rain-${n}`))
    const at = places()
    const s = at.stage?.getBoundingClientRect()
    const b = at.box?.getBoundingClientRect()
    stage = s ? { x: s.left - area.left + s.width / 2, bottom: s.bottom - area.top, eyesY: s.top - area.top + s.height * 0.66 } : null
    eyes = at.stage?.querySelector<SVGElement>(".gs-eyes") ?? null
    box = s && b ? { left: b.left - area.left + 26, right: b.right - area.left - 26, top: b.top - area.top } : null
    slots = box ? Array<boolean>(Math.floor((box.right - box.left) / SLOT)).fill(false) : []
    const count = Math.round(Math.min(90, (w * h) / 13_500))
    while (drops.length < count) drops.push(fresh({ icon: drops.length }, rnd() * h * 1.2 - h * 0.2))
    drops.length = count
    for (const d of drops) d.rest = 0
    if (!still) return
    // The still picture has a few symbols standing on the box already.
    for (const d of drops.slice(0, slots.length / 3)) settle(d, Math.floor(rnd() * slots.length))
    paint()
  }

  function settle(d: Drop, slot: number) {
    if (!box || slot < 0 || slot >= slots.length || slots[slot]) return
    slots[slot] = true
    Object.assign(d, { slot, x: box.left + (slot + 0.5) * SLOT, y: box.top - d.size * 0.46, rest: 300 + rnd() * 700, tilt: (rnd() - 0.5) * 0.3, vx: 0, vy: 0 })
  }

  function lift(d: Drop, vx: number, vy: number) {
    slots[d.slot] = false
    Object.assign(d, { rest: 0, free: 70, vx, vy })
  }

  function move(d: Drop, dt: number) {
    const dx = d.x - pointer.x
    const dy = d.y - pointer.y
    const far = Math.hypot(dx, dy) || 1
    if (d.rest > 0) {
      d.rest -= dt
      if (far < 60) lift(d, pointer.dx * 0.3 + (rnd() - 0.5) * 4, -4 - rnd() * 3)
      else if (d.rest <= 0) lift(d, (rnd() - 0.5) * 5, -3)
      return
    }
    if (far < 140) {
      const force = (1 - far / 140) * dt
      d.vx += ((dx / far) * 0.9 + pointer.dx * 0.05) * force
      d.vy += ((dy / far) * 0.7 + pointer.dy * 0.05) * force
    }
    d.vx *= 0.96
    d.vy *= 0.95
    // Nearer symbols are larger and fall faster.
    const fall = d.vy + 0.35 + d.size * 0.045
    const before = d.y
    d.x += (d.vx + wind) * dt
    d.y += fall * dt
    // They sway, but stay upright enough to be recognised.
    d.tilt += (d.spin + d.vx * 0.008 - d.tilt * 0.012) * dt
    d.free = Math.max(0, d.free - dt)
    const floor = box ? box.top - d.size * 0.46 : 0
    if (box && !d.free && d.size > 23 && before < floor && d.y >= floor) settle(d, Math.floor((d.x - box.left) / SLOT))
    if (d.y > h + 40 || d.x < -60 || d.x > w + 60) fresh(d)
  }

  function paintDrop(d: Drop) {
    let alpha = 0.22 + (d.size - 17) * 0.026
    if (d.rest > 0) alpha = 0.95
    else if (!stage) {
      if (w < MARGIN_FROM || Math.abs(d.x - w / 2) < HALF_COLUMN) return
    } else if (box) {
      // Never over the words: gone below the top of the box, and thinning out across the greeting.
      const inside = d.x > box.left - 50 && d.x < box.right + 50
      if (inside && d.y > box.top - 6) return
      if (d.y > box.top) alpha *= Math.max(0, 1 - (d.y - box.top) / (h - box.top - 60))
      if (inside && d.y > stage.bottom - 14 && Math.abs(d.x - w / 2) < 270) alpha *= 0.12
    }
    const scale = d.size / 24
    g!.save()
    g!.globalAlpha = Math.min(1, alpha)
    g!.translate(d.x, d.y)
    g!.rotate(d.tilt)
    g!.scale(scale, scale)
    g!.translate(-12, -12)
    g!.strokeStyle = colours[d.colour]!
    g!.lineWidth = 1.5 / scale ** 0.5
    g!.stroke(icons[d.icon]!)
    g!.restore()
  }

  function paint() {
    g!.clearRect(0, 0, w, h)
    g!.lineCap = g!.lineJoin = "round"
    for (const d of drops) paintDrop(d)
  }

  /** The assistant watches the pointer, then what is being written, and otherwise a falling symbol. */
  function watch(now: number, dt: number) {
    if (!eyes || !stage) return
    let at: { x: number; y: number } = drops[0] ?? { x: 0, y: 0 }
    if (now - moved < 2500 && pointer.x > -1e3) at = pointer
    else if (box && places().box?.contains(document.activeElement)) at = { x: box.left + 100, y: box.top + 30 }
    const dx = at.x - stage.x
    const dy = at.y - stage.eyesY
    const d = Math.hypot(dx, dy) || 1
    const reach = Math.min(1, d / 160) * 20
    const ease = 1 - 0.86 ** dt
    gaze.x += ((dx / d) * reach - gaze.x) * ease
    gaze.y += ((dy / d) * reach - gaze.y) * ease
    eyes.style.transform = `translate(${gaze.x.toFixed(1)}px, ${gaze.y.toFixed(1)}px)`
  }

  function tick(now: number) {
    const dt = Math.min(2.2, (now - last) / 16.7)
    last = now
    wind *= 0.96
    for (const d of drops) move(d, dt)
    paint()
    watch(now, dt)
    pointer.dx *= 0.85
    pointer.dy *= 0.85
    frame = visible ? requestAnimationFrame(tick) : 0
  }

  function onMove(e: PointerEvent) {
    const area = canvas.getBoundingClientRect()
    const x = e.clientX - area.left
    const y = e.clientY - area.top
    const jump = Math.abs(x - pointer.x) > 300
    pointer.dx = jump ? 0 : x - pointer.x
    pointer.dy = jump ? 0 : y - pointer.y
    pointer.x = x
    pointer.y = y
    moved = performance.now()
    wind += Math.max(-0.12, Math.min(0.12, pointer.dx * 0.004))
  }
  const away = () => Object.assign(pointer, { x: -1e4, y: -1e4, dx: 0, dy: 0 })
  const onUp = (e: PointerEvent) => e.pointerType !== "mouse" && away()

  /** Follows the page only when the stage has moved against the canvas, which happens on very low screens. */
  function onScroll() {
    const at = places().stage
    if (!at || !stage) return
    if (Math.abs(at.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top - stage.bottom) > 1) measure()
  }

  const sized = new ResizeObserver(measure)
  function refresh() {
    sized.disconnect()
    const at = places()
    for (const el of [canvas, at.stage, at.box]) if (el) sized.observe(el)
  }
  refresh()
  addEventListener("scroll", onScroll, { passive: true })
  const seen = new IntersectionObserver(([e]) => {
    visible = e!.isIntersecting
    if (!visible || still || frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  })
  if (!still) {
    seen.observe(canvas)
    addEventListener("pointermove", onMove, { passive: true })
    addEventListener("pointerup", onUp)
    document.documentElement.addEventListener("pointerleave", away)
  }

  return {
    refresh,
    toss() {
      if (still) {
        for (const d of drops) fresh(d, rnd() * h)
        return measure()
      }
      slots.fill(false)
      for (const d of drops) Object.assign(d, { rest: 0, free: 60, vx: (rnd() - 0.5) * 14, vy: -6 - rnd() * 11 })
    },
    stop() {
      cancelAnimationFrame(frame)
      visible = false
      sized.disconnect()
      seen.disconnect()
      removeEventListener("scroll", onScroll)
      removeEventListener("pointermove", onMove)
      removeEventListener("pointerup", onUp)
      document.documentElement.removeEventListener("pointerleave", away)
    },
  }
}
