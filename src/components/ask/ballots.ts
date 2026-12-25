import { SEATS } from "./seats"

/**
 * The /ask background. Ballots drift down, give way to the pointer and settle on
 * the message box; 47 of them gather into a parliament behind the assistant.
 * One canvas, no library. Without motion it draws a single still picture.
 */
type Ballot = { x: number; y: number; size: number; vx: number; vy: number; turn: number; sway: number; pace: number; tilt: number; mark: number; ink: string; rest: number; column: number; free: number }
type Places = { stage: HTMLElement | null; box: HTMLElement | null }
type Options = { canvas: HTMLCanvasElement; places: () => Places; still: boolean }
export type Field = {
  /** Throws the ballots in the air. */
  toss: () => void
  /** Call when the stage or the message box appears, moves or goes away. */
  refresh: () => void
  stop: () => void
}

const INK = "#12312c"
const BLUE = "#2a52be"
const SEAT = "#b9c6bd"
const EDGE = "#8c9b93"
/** Width of one stack of settled ballots, and how high it may grow. */
const COLUMN = 16
const STACK = 20
/** Beside a conversation, ballots fall only in the margins. */
const MARGIN_FROM = 1000
const HALF_COLUMN = 410

const rnd = Math.random

export function startBallots({ canvas, places, still }: Options): Field {
  const g = canvas.getContext("2d")
  if (!g) return { toss: () => {}, refresh: () => {}, stop: () => {} }
  let w = 0
  let h = 0
  let stage: { x: number; y: number; r: number } | null = null
  let box: { left: number; right: number; top: number } | null = null
  let stacks: number[] = []
  let bars: SVGRectElement[] = []
  const ballots: Ballot[] = []
  const seats = SEATS.map((s) => ({ ...s, fromX: rnd() - 0.5, fromY: 0.5 + rnd() * 0.4, near: 0 }))
  const pointer = { x: -1e4, y: -1e4, dx: 0, dy: 0 }
  let wind = 0
  let began = performance.now()
  let last = began
  let frame = 0
  let visible = true

  function drop(b: Partial<Ballot>, y = -30 - rnd() * 80): Ballot {
    return Object.assign(b, {
      x: rnd() * w,
      y,
      size: 0.65 + rnd() * 0.75,
      vx: 0,
      vy: 0,
      turn: rnd() * 6.3,
      sway: rnd() * 6.3,
      pace: 0.6 + rnd() * 1.4,
      tilt: (rnd() - 0.5) * 1.2,
      mark: Math.floor(rnd() * 3),
      ink: rnd() < 0.16 ? BLUE : INK,
      rest: 0,
      column: 0,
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
    const at = places()
    const s = at.stage?.getBoundingClientRect()
    const b = at.box?.getBoundingClientRect()
    if (s && !stage) began = performance.now()
    stage = s ? { x: s.left - area.left + s.width / 2, y: s.bottom - area.top - s.height * 0.04, r: Math.min(s.width / 2 - 14, s.height * 0.93) } : null
    if (stage) at.stage!.style.setProperty("--seats", `${stage.r}px`)
    bars = at.stage ? [...at.stage.querySelectorAll<SVGRectElement>(".an-bars rect")] : []
    box = s && b ? { left: b.left - area.left, right: b.right - area.left, top: b.top - area.top } : null
    stacks = box ? Array<number>(Math.ceil((box.right - box.left) / COLUMN)).fill(0) : []
    const count = Math.round(Math.min(120, (w * h) / 11_000))
    while (ballots.length < count) ballots.push(drop({}, rnd() * h * 1.1 - h * 0.1))
    ballots.length = count
    for (const one of ballots) one.rest = 0
    if (!still) return
    // The still picture has a few ballots lying on the box already.
    for (const one of box ? ballots.slice(0, count / 3) : []) {
      one.x = box!.left + 24 + rnd() * (box!.right - box!.left - 48)
      settle(one)
    }
    paint(began)
  }

  function settle(b: Ballot) {
    b.column = Math.floor((b.x - box!.left) / COLUMN)
    b.y = box!.top - 3 - stacks[b.column]!
    b.rest = 600 + rnd() * 900
    b.tilt = Math.PI / 2 + (rnd() - 0.5) * 0.6
    b.turn = 0
    stacks[b.column]! += 4
  }

  function lift(b: Ballot) {
    stacks[b.column] = Math.max(0, (stacks[b.column] ?? 0) - 4)
    b.rest = 0
    b.free = 70
  }

  function move(b: Ballot, dt: number) {
    const dx = b.x - pointer.x
    const dy = b.y - pointer.y
    const d = Math.hypot(dx, dy) || 1
    if (b.rest > 0) {
      b.rest -= dt
      if (d < 60) {
        lift(b)
        b.vx = pointer.dx * 0.3 + (rnd() - 0.5) * 4
        b.vy = -3 - rnd() * 3
      } else if (b.rest <= 0) {
        lift(b)
        b.vx = b.x < w / 2 ? -2.4 : 2.4
        b.vy = -1
      }
      return
    }
    b.turn += 0.03 * b.pace * dt
    b.sway += 0.018 * b.pace * dt
    if (d < 130) {
      const force = (1 - d / 130) * dt
      b.vx += ((dx / d) * 0.8 + pointer.dx * 0.05) * force
      b.vy += ((dy / d) * 0.6 + pointer.dy * 0.05) * force
    }
    b.vx *= 0.96
    b.vy *= 0.95
    const fall = b.vy + 0.55 + 0.5 * b.size
    b.x += (b.vx + Math.sin(b.sway) * 0.7 * b.size + wind) * dt
    b.y += fall * dt
    b.tilt += (Math.sin(b.sway) * 0.008 + b.vx * 0.01) * dt
    b.free = Math.max(0, b.free - dt)
    if (box && !b.free && fall > 0 && b.size > 0.85 && b.x > box.left + COLUMN && b.x < box.right - COLUMN) {
      const stack = stacks[Math.floor((b.x - box.left) / COLUMN)] ?? STACK
      const top = box.top - 3 - stack
      if (stack < STACK && b.y > top - 4 && b.y < top + 7) settle(b)
    }
    if (b.y > h + 30 || b.x < -60 || b.x > w + 60) drop(b)
  }

  function ballot(x: number, y: number, bw: number, bh: number, tilt: number, turn: number, ink: string, mark: number, alpha: number) {
    g!.save()
    g!.translate(x, y)
    g!.rotate(tilt)
    g!.scale(turn, 1)
    g!.globalAlpha = alpha
    g!.fillStyle = "#fff"
    g!.strokeStyle = EDGE
    g!.lineWidth = 1.1
    g!.beginPath()
    g!.rect(-bw / 2, -bh / 2, bw, bh)
    g!.fill()
    g!.stroke()
    const u = bw * 0.2
    g!.strokeStyle = ink
    g!.lineWidth = 1.8
    g!.beginPath()
    if (mark === 0) {
      g!.moveTo(-u, -u)
      g!.lineTo(u, u)
      g!.moveTo(u, -u)
      g!.lineTo(-u, u)
    } else if (mark === 1) {
      g!.moveTo(-u * 1.2, 0)
      g!.lineTo(-u * 0.2, u)
      g!.lineTo(u * 1.4, -u * 1.1)
    } else {
      g!.moveTo(-u * 1.3, -u)
      g!.lineTo(u * 1.3, -u)
      g!.moveTo(-u * 1.3, u * 0.6)
      g!.lineTo(u * 0.5, u * 0.6)
    }
    g!.stroke()
    g!.restore()
  }

  function paintBallot(b: Ballot) {
    let alpha = 0.35 + 0.5 * (b.size - 0.65)
    if (b.rest > 0) alpha = 1
    else if (!stage) {
      if (w < MARGIN_FROM || Math.abs(b.x - w / 2) < HALF_COLUMN) return
    } else if (box && b.x > box.left - 6 && b.x < box.right + 6) {
      // Never over the words: hidden below the box, faint across the greeting.
      if (b.y > box.top) return
      if (b.y > stage.y + 8) alpha *= 0.35
    }
    ballot(b.x, b.y, 13 * b.size, 17 * b.size, b.tilt, b.rest > 0 ? 1 : Math.max(0.14, Math.abs(Math.cos(b.turn))), b.ink, b.mark, alpha)
  }

  function paintSeats(now: number) {
    if (!stage) return
    const t = (now - began) / 1000
    seats.forEach((s, i) => {
      const part = still ? 1 : Math.max(0, Math.min(1, (t - 0.25 - i * 0.022) / 0.95))
      const eased = 1 - (1 - part) ** 3
      let x = stage!.x + s.x * stage!.r + (1 - eased) * s.fromX * w * 0.9
      let y = stage!.y + s.y * stage!.r - (1 - eased) * s.fromY * h
      const d = Math.hypot(x - pointer.x, y - pointer.y) || 1
      s.near += (Math.max(0, 1 - d / 95) - s.near) * 0.18
      if (part === 1 && d < 95) {
        x += ((x - pointer.x) / d) * s.near * 5
        y += ((y - pointer.y) / d) * s.near * 5
      }
      const r = stage!.r * 0.047 * (1 + s.near * 0.5)
      if (eased < 0.85) return ballot(x, y, r * 2, r * 2.6, (1 - eased) * 5 + i, 1, INK, 0, Math.min(1, part * 4))
      // Once seated, they are counted from left to right.
      const counted = !still && t > 1.9 + i * 0.03 && t < 1.9 + 47 * 0.03 + 1.2
      g!.fillStyle = counted || s.near > 0.12 ? BLUE : SEAT
      g!.beginPath()
      g!.arc(x, y, r, 0, 7)
      g!.fill()
    })
  }

  function paint(now: number) {
    g!.clearRect(0, 0, w, h)
    for (const b of ballots) paintBallot(b)
    paintSeats(now)
  }

  function tick(now: number) {
    const dt = Math.min(2.2, (now - last) / 16.7)
    last = now
    wind *= 0.96
    for (const b of ballots) move(b, dt)
    paint(now)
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
    // The bars in the assistant's glasses follow the pointer.
    bars.forEach((bar, i) => (bar.style.transform = `scaleY(${(0.45 + 0.65 * Math.abs(Math.sin(x / 170 + i * 1.1))).toFixed(2)})`))
    wind += Math.max(-0.12, Math.min(0.12, pointer.dx * 0.004))
  }
  const away = () => Object.assign(pointer, { x: -1e4, y: -1e4, dx: 0, dy: 0 })
  const onUp = (e: PointerEvent) => e.pointerType !== "mouse" && away()

  /** Follows the page only when the stage has moved against the canvas, which happens on very low screens. */
  function onScroll() {
    const at = places().stage
    if (!at || !stage) return
    const s = at.getBoundingClientRect()
    if (Math.abs(s.bottom - canvas.getBoundingClientRect().top - s.height * 0.04 - stage.y) > 1) measure()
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
        for (const b of ballots) drop(b, rnd() * h)
        return measure()
      }
      for (const b of ballots) Object.assign(b, { rest: 0, free: 60, vx: (rnd() - 0.5) * 12, vy: -6 - rnd() * 9 })
      stacks.fill(0)
      began = performance.now() - 1650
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
