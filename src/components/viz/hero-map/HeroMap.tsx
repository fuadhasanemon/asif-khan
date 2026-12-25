"use client"

import { useEffect, useRef, useState } from "react"

import { useStill } from "@/components/ask/still"
import { useTheme } from "@/components/site/ThemeToggle"

import { ASPECT, COLS, CORRIDORS, LAND, ROW_STEP, type Corridor } from "./data"

const PEOPLE_PER_DOT = 250 // thousand
const REACH = 16 // px between the pointer and a line

type Traveller = { corridor: number; at: number; pace: number; side: number }
type Curve = { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; weight: number }

/** A repeatable scatter, so the still picture is the same on every visit. */
const scatter = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

const TRAVELLERS: Traveller[] = CORRIDORS.flatMap((c, corridor) =>
  Array.from({ length: Math.round(c.thousands / PEOPLE_PER_DOT) }, (_, i) => {
    const seed = corridor * 61 + i
    const span = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1])
    return {
      corridor,
      at: scatter(seed),
      pace: (0.014 + 0.008 * scatter(seed + 7)) / Math.max(span, 0.05),
      side: (scatter(seed + 13) + scatter(seed + 29) - 1) * 0.011,
    }
  }),
)

/** Every line rises on the same side of its direction, so the two ways between a pair stay apart. */
function curve({ a, b, thousands }: Corridor, w: number, pad: number): Curve {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lift = 0.2 + 0.1 * Math.min(1, Math.hypot(dx, dy) * 2)
  const up = dx < 0 ? 1 : -1
  return {
    x0: a[0] * w,
    y0: a[1] * w + pad,
    cx: (a[0] + dx / 2 - dy * lift * up) * w,
    cy: (a[1] + dy / 2 - Math.abs(dx) * lift - Math.abs(dy) * 0.05) * w + pad,
    x1: b[0] * w,
    y1: b[1] * w + pad,
    weight: 0.6 + thousands / 6000,
  }
}

function point(c: Curve, t: number) {
  const s = 1 - t
  return [s * s * c.x0 + 2 * s * t * c.cx + t * t * c.x1, s * s * c.y0 + 2 * s * t * c.cy + t * t * c.y1] as const
}

/** What the map shows. The whole line comes and goes together; a phone breaks it after the first sentence. */
const NOTE = ["The world’s 40 largest migration corridors.", "One moving dot is 250,000 people."]

const millions = (thousands: number) => `${(thousands / 1000).toFixed(1)} million people`

/**
 * The hero's moving field: a dotted world, and people on its 40 largest
 * migration corridors, one moving dot for every 250,000 of them. It is drawn
 * on one canvas once the page is idle, so the name stays the first thing
 * painted. Pointing at a line names it. Paused or reduced motion holds a still.
 */
export function HeroMap() {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointed = useRef<number | null>(null)
  const redraw = useRef<() => void>(() => {})
  const [named, setNamed] = useState<number | null>(null)
  const still = useStill()
  const theme = useTheme()

  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    const ctx = cv?.getContext("2d")
    if (!el || !cv || !ctx) return

    const css = getComputedStyle(el)
    const color = (name: string) => css.getPropertyValue(name).trim()
    const paint = { land: color("--map-land"), line: color("--map-line"), people: color("--map-people"), hot: color("--map-hot") }

    const ground = document.createElement("canvas")
    let w = 0
    let h = 0
    let ratio = 1
    let curves: Curve[] = []
    let clock = 0
    let last = 0
    let frame = 0
    let seen = true

    const strokeCurve = (c: CanvasRenderingContext2D, q: Curve) => {
      c.beginPath()
      c.moveTo(q.x0, q.y0)
      c.quadraticCurveTo(q.cx, q.cy, q.x1, q.y1)
      c.stroke()
    }

    const lay = () => {
      w = el.clientWidth
      h = el.clientHeight
      ratio = Math.min(2, window.devicePixelRatio || 1)
      if (!w || !h) return
      const pad = h - w * ASPECT
      for (const c of [cv, ground]) {
        c.width = Math.round(w * ratio)
        c.height = Math.round(h * ratio)
      }
      curves = CORRIDORS.map((c) => curve(c, w, pad))
      const g = ground.getContext("2d")!
      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      g.fillStyle = paint.land
      const step = w / COLS
      const r = step * 0.33
      LAND.forEach((runs, row) => {
        const y = row * ROW_STEP * w + pad
        for (const [from, length] of runs) {
          for (let c = from; c < from + length; c++) {
            g.beginPath()
            g.arc((c + (row % 2 ? 0.5 : 0)) * step, y, r, 0, 7)
            g.fill()
          }
        }
      })
      g.strokeStyle = paint.line
      curves.forEach((q) => {
        g.lineWidth = q.weight
        strokeCurve(g, q)
      })
      draw()
    }

    const draw = () => {
      if (!w || !h) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      ctx.drawImage(ground, 0, 0)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const hot = pointed.current
      const hotCurve = hot === null ? undefined : curves[hot]
      if (hotCurve) {
        ctx.strokeStyle = paint.hot
        ctx.lineWidth = 2
        strokeCurve(ctx, hotCurve)
      }
      const r = Math.max(1.3, Math.min(2.5, w / 380))
      for (const p of TRAVELLERS) {
        const t = (p.at + clock * p.pace) % 1
        const q = curves[p.corridor]
        if (!q) continue
        const [x, y] = point(q, t)
        const [nx, ny] = point(q, Math.min(1, t + 0.01))
        const d = Math.hypot(nx - x, ny - y) || 1
        const off = p.side * w * Math.sin(Math.PI * t)
        ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 9) * (hot === null || hot === p.corridor ? 1 : 0.35)
        ctx.fillStyle = hot === p.corridor ? paint.hot : paint.people
        ctx.beginPath()
        ctx.arc(x - ((ny - y) / d) * off, y + ((nx - x) / d) * off, r, 0, 7)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    redraw.current = draw

    const tick = (now: number) => {
      clock += Math.min(0.05, (now - last) / 1000)
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    }
    const run = () => {
      cancelAnimationFrame(frame)
      if (still || !seen || document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }

    const size = new ResizeObserver(lay)
    const view = new IntersectionObserver(([entry]) => {
      seen = entry?.isIntersecting ?? true
      run()
    })
    const begin = () => {
      size.observe(el)
      view.observe(el)
      document.addEventListener("visibilitychange", run)
      el.dataset.drawn = ""
    }
    const idle = "requestIdleCallback" in window
    const id = idle ? window.requestIdleCallback(begin, { timeout: 1500 }) : window.setTimeout(begin, 300)

    const aim = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect()
      const px = e.clientX - b.left
      const py = e.clientY - b.top
      let best: number | null = null
      let near = REACH
      if (px >= 0 && py >= 0 && px <= b.width && py <= b.height) {
        curves.forEach((q, i) => {
          for (let t = 0; t <= 1; t += 0.05) {
            const [x, y] = point(q, t)
            const d = Math.hypot(x - px, y - py)
            if (d < near) {
              near = d
              best = i
            }
          }
        })
      }
      if (best === pointed.current) return
      pointed.current = best
      setNamed(best)
      redraw.current()
    }
    const hero = el.closest<HTMLElement>(".hero")
    const leave = () => {
      pointed.current = null
      setNamed(null)
      redraw.current()
    }
    hero?.addEventListener("pointermove", aim)
    hero?.addEventListener("pointerdown", aim)
    hero?.addEventListener("pointerleave", leave)

    return () => {
      if (idle) window.cancelIdleCallback(id)
      else clearTimeout(id)
      cancelAnimationFrame(frame)
      size.disconnect()
      view.disconnect()
      document.removeEventListener("visibilitychange", run)
      hero?.removeEventListener("pointermove", aim)
      hero?.removeEventListener("pointerdown", aim)
      hero?.removeEventListener("pointerleave", leave)
    }
  }, [still, theme])

  const c = named === null ? null : CORRIDORS[named]
  return (
    <figure className="hero-map">
      <div ref={box} className="hero-map-field" id="hero-field" aria-hidden="true">
        <canvas ref={canvas} />
      </div>
      <figcaption>
        {c ? (
          <strong>
            From {c.from} to {c.to}: {millions(c.thousands)}
          </strong>
        ) : (
          <span className="hero-map-note">
            <span>{NOTE[0]}</span>{" "}
            <span>
              {NOTE[1]} <span className="hero-map-source">Source: </span>UN DESA, 2024.
            </span>
          </span>
        )}
      </figcaption>
    </figure>
  )
}
