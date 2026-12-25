/**
 * The game in the corner button: symbols fall, and the assistant runs under each
 * one and catches it in its cap. It plays while the visitor scrolls, moves or
 * types and rests a few seconds after they stop, so it never pulls at the eye of
 * someone reading. Distances are in hundredths of the round window.
 */
import { ICONS } from "./icons"

type Drop = { el: SVGPathElement; icon: number; x: number; y: number; vx: number; vy: number; tilt: number; spin: number; /** 1 in the air, then down to 0 as it goes into the cap. */ size: number; caught: boolean }

/** Where the cap opens, and where the face stands. */
const CAP_Y = 60
const EYES_Y = 78
const FALL = 0.78
const REST_AFTER = 4_000
/** Shortest time between two pictures, in ms: phones draw every second one, which leaves the page more time. */
const pace = () => (matchMedia("(pointer: coarse)").matches ? 25 : 0)
const LEFT = 31
const RIGHT = 69

const between = (a: number, b: number) => a + Math.random() * (b - a)

export type Catch = { /** Throws the symbols back up. */ toss: () => void; stop: () => void }

export function startCatch(scene: HTMLElement, still: boolean): Catch {
  const face = scene.querySelector<HTMLElement>(".ask-face")!
  const eyes = scene.querySelector<SVGElement>(".gs-eyes")!
  const drops: Drop[] = [...scene.querySelectorAll<SVGPathElement>(".ask-falling path")].map((el, i) => ({
    el,
    icon: i * 5,
    ...{ x: [33, 67, 50][i % 3]!, y: [30, 18, -40][i % 3]! },
    ...{ vx: 0, vy: 0, tilt: i ? 8 : -10, spin: 0, size: 1, caught: false },
  }))
  let x = 50
  let hop = 0
  let hopSpeed = 0
  let lean = 0
  const gaze = { x: 0, y: 0 }
  let last = 0
  let frame = 0
  let awake = 0
  const least = pace()

  function again(d: Drop) {
    // Never above another one, so there is always time to get under both.
    const top = Math.min(0, ...drops.filter((o) => o !== d && !o.caught).map((o) => o.y))
    d.icon = (d.icon + 5) % ICONS.length
    Object.assign(d, { x: between(LEFT, RIGHT), y: top - between(34, 60), vx: 0, vy: 0, tilt: between(-14, 14), spin: between(-0.4, 0.4), size: 1, caught: false })
    d.el.setAttribute("d", ICONS[d.icon]!)
  }

  function draw() {
    for (const d of drops) d.el.setAttribute("transform", `translate(${d.x.toFixed(2)} ${d.y.toFixed(2)}) rotate(${d.tilt.toFixed(1)}) scale(${(0.92 * d.size).toFixed(3)}) translate(-12 -12)`)
    const unit = scene.clientWidth / 100
    face.style.transform = `translate(${((x - 50) * unit).toFixed(2)}px, ${(hop * unit).toFixed(2)}px) rotate(${lean.toFixed(2)}deg)`
    eyes.style.transform = `translate(${gaze.x.toFixed(1)}px, ${gaze.y.toFixed(1)}px)`
  }

  function step(dt: number, now: number) {
    const next = drops.filter((d) => !d.caught && d.vy >= 0 && d.y < CAP_Y).sort((a, b) => b.y - a.y)[0]
    const resting = now > awake
    for (const d of drops) {
      if (d.caught) {
        d.size -= 0.09 * dt
        d.x += (x - d.x) * 0.4 * dt
        d.y += 0.7 * dt
        if (d.size <= 0) again(d)
        continue
      }
      // Once it rests, what is still above the window waits there.
      if (resting && d.y < -12) continue
      d.vy = Math.min(FALL, d.vy + 0.07 * dt)
      d.x = Math.max(LEFT - 6, Math.min(RIGHT + 6, d.x + d.vx * dt))
      d.y += d.vy * dt
      d.tilt += d.spin * dt
      if (d.vy > 0 && d.y >= CAP_Y && d.y < CAP_Y + 8 && Math.abs(d.x - x) < 13) {
        d.caught = true
        hopSpeed = 1.1
      } else if (d.y > 118) again(d)
    }
    const speed = Math.max(-1.5, Math.min(1.5, ((next?.y ?? -99) > -12 ? next!.x - x : (50 - x) * 0.5) * 0.11))
    x += speed * dt
    lean += (speed * 5 - lean) * 0.2 * dt
    hopSpeed += (-hop * 0.09 - hopSpeed * 0.16) * dt
    hop += hopSpeed * dt
    const near = next && next.y > CAP_Y - 24 && Math.abs(next.x - x) < 20
    face.classList.toggle("is-tipped", Boolean(near) || drops.some((d) => d.caught && d.size > 0.35))
    const to = next && next.y > -12 ? { x: next.x - x, y: next.y - EYES_Y } : { x: 0, y: 0 }
    const far = Math.hypot(to.x, to.y) || 1
    gaze.x += ((to.x / far) * 20 - gaze.x) * 0.2 * dt
    gaze.y += ((to.y / far) * 20 - gaze.y) * 0.2 * dt
    return resting && !drops.some((d) => d.caught || d.y >= -12) && Math.abs(x - 50) + Math.abs(hop) + Math.abs(lean) < 0.6
  }

  function tick(now: number) {
    if (now - last < least) {
      frame = requestAnimationFrame(tick)
      return
    }
    const dt = Math.min(2.5, (now - last) / 16.7)
    last = now
    const done = step(dt, now)
    draw()
    frame = done ? 0 : requestAnimationFrame(tick)
  }
  function wake() {
    awake = performance.now() + REST_AFTER
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  for (const d of drops) d.el.setAttribute("d", ICONS[d.icon]!)
  draw()
  const signs = ["scroll", "pointermove", "keydown"] as const
  if (!still) {
    for (const s of signs) addEventListener(s, wake, { passive: true })
    wake()
  }
  return {
    toss() {
      if (still) return
      for (const d of drops) Object.assign(d, { x, y: CAP_Y - 6, vx: between(-0.5, 0.5), vy: between(-3.4, -2.4), size: 1, caught: false, spin: between(-3, 3) })
      hopSpeed = 1.8
      wake()
    },
    stop() {
      cancelAnimationFrame(frame)
      for (const s of signs) removeEventListener(s, wake)
    },
  }
}
