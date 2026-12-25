"use client"

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react"

import { animateDiagram } from "@/lib/motion"
import type { ThreadIdT } from "@/lib/schemas"

/**
 * Research-line diagrams, ported from the prototype SVGs.
 * - `.a-bar`, `.a-draw`, `.a-fade`: one-shot entrance (GSAP in the motion step).
 * - `.loop-only` groups hold the continuous loops (SMIL / CSS keyframes);
 *   moving dots stay hidden until their motion begins (the prototype showed
 *   them at the SVG origin for the first 1.4 s);
 *   `.still-only` groups hold the static stand-ins. A CSS media query swaps
 *   them under prefers-reduced-motion, so no JavaScript is involved.
 * - Pointer response (decorative; the stage text carries the meaning):
 *   counting: the dashed reference line follows the pointer and the counts
 *   that fall short of it recede; migration: the route nearest the pointer
 *   comes forward; AI: holding the pointer on the human checkpoint pauses the
 *   cases there.
 */

type Pt = { x: number; y: number } | null
export function ThreadDiagram({ thread, label, animate = false }: { thread: ThreadIdT; label: string; animate?: boolean }) {
  const ref = useRef<SVGSVGElement>(null)
  const [pt, setPt] = useState<Pt>(null)

  /** Pointer position in the diagram's own 520×240 coordinates. */
  function move(e: PointerEvent<SVGSVGElement>) {
    const svg = ref.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    setPt({ x: p.x, y: p.y })
  }

  // After a thread switch, play the entrance as the new diagram mounts (before paint).
  // The first diagram on the page is animated by the reveal layer instead.
  useLayoutEffect(() => {
    if (!animate) return
    const tl = animateDiagram(ref.current)
    return () => {
      tl?.kill()
    }
  }, [animate])
  return (
    <svg
      ref={ref}
      viewBox="0 0 520 240"
      role="img"
      aria-label={label}
      className={`diagram${pt ? " is-live" : ""}${thread === "ai" && pt && Math.hypot(pt.x - 260, pt.y - 120) < 70 ? " is-held" : ""}`}
      onPointerMove={move}
      onPointerLeave={() => setPt(null)}
    >
      {thread === "count" ? <CountArt pt={pt} /> : thread === "mig" ? <MigrationArt pt={pt} /> : <AiArt />}
    </svg>
  )
}

const COUNTS = [
  { y: 36, w: 330, fill: "var(--color-mark)", opacity: undefined, delay: ".1s" },
  { y: 72, w: 214, fill: "var(--color-mark)", opacity: "0.55", delay: ".25s" },
  { y: 108, w: 430, fill: "var(--color-docket)", opacity: undefined, delay: ".4s" },
  { y: 144, w: 138, fill: "var(--color-mark)", opacity: "0.35", delay: ".55s" },
  { y: 180, w: 286, fill: "var(--color-signal)", opacity: undefined, delay: ".7s" },
]

function CountArt({ pt }: { pt: Pt }) {
  const marker = pt ? Math.min(500, Math.max(60, pt.x)) : 290
  return (
    <>
      <line x1="40" y1="20" x2="40" y2="220" stroke="var(--color-graphite)" strokeWidth="1.5" />
      {COUNTS.map((c) => (
        <rect
          key={c.y}
          className={`a-bar${pt && 40 + c.w < marker ? " d-dim" : ""}`}
          x="40"
          y={c.y}
          width={c.w}
          height="18"
          fill={c.fill}
          opacity={c.opacity}
          style={{ animationDelay: c.delay }}
        />
      ))}
      <line className="a-fade" x1={marker} y1="20" x2={marker} y2="220" stroke="var(--color-graphite)" strokeWidth="1" strokeDasharray="4 5" />
    </>
  )
}

const DIRECT = "M100 120 L 420 120"
const UPPER = "M100 120 C 180 30, 340 30, 420 120"
const LOWER = "M100 120 C 180 210, 340 210, 420 120"

function MigrationArt({ pt }: { pt: Pt }) {
  const near = pt ? (pt.y < 85 ? "upper" : pt.y > 155 ? "lower" : "direct") : null
  const cls = (route: string) => `a-draw${near ? (near === route ? " d-hot" : " d-dim") : ""}`
  return (
    <>
      <path className={cls("upper")} pathLength={1} d={UPPER} fill="none" stroke="var(--color-mark)" strokeWidth="1.5" opacity="0.45" />
      <path className={cls("direct")} pathLength={1} d={DIRECT} fill="none" stroke="var(--color-docket)" strokeWidth="3" style={{ animationDelay: ".2s" }} />
      <path className={cls("lower")} pathLength={1} d={LOWER} fill="none" stroke="var(--color-mark)" strokeWidth="1.5" opacity="0.45" style={{ animationDelay: ".4s" }} />
      <line x1="260" y1="30" x2="260" y2="104" stroke="var(--color-graphite)" strokeWidth="4" />
      <line x1="260" y1="136" x2="260" y2="212" stroke="var(--color-graphite)" strokeWidth="4" />
      <circle cx="80" cy="120" r="22" fill="var(--color-paper)" stroke="var(--color-mark)" strokeWidth="2" />
      <circle cx="440" cy="120" r="22" fill="var(--color-paper)" stroke="var(--color-mark)" strokeWidth="2" />
      <g className="loop-only">
        <circle r="5" fill="var(--color-signal)" visibility="hidden">
          <set attributeName="visibility" to="visible" begin="1.4s" />
          <animateMotion dur="4.5s" begin="1.4s" repeatCount="indefinite" path={DIRECT} />
        </circle>
        <circle r="5" fill="var(--color-signal)" visibility="hidden">
          <set attributeName="visibility" to="visible" begin="3.6s" />
          <animateMotion dur="4.5s" begin="3.6s" repeatCount="indefinite" path={DIRECT} />
        </circle>
        <circle r="4" fill="var(--color-mark)" opacity="0.6" visibility="hidden">
          <set attributeName="visibility" to="visible" begin="1.6s" />
          <animateMotion dur="5s" begin="1.6s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0.47;0.47" keyTimes="0;0.6;1" path={UPPER} />
        </circle>
        <circle r="4" fill="var(--color-mark)" opacity="0.6" visibility="hidden">
          <set attributeName="visibility" to="visible" begin="2.4s" />
          <animateMotion dur="5s" begin="2.4s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0.47;0.47" keyTimes="0;0.6;1" path={LOWER} />
        </circle>
      </g>
    </>
  )
}

function AiArt() {
  return (
    <>
      <line x1="20" y1="120" x2="500" y2="120" stroke="var(--color-graphite)" strokeWidth="1.5" />
      <g className="loop-only">
        <rect className="a-flow" x="20" y="108" width="24" height="24" style={{ animationDelay: "0s" }} />
        <rect className="a-flow" x="20" y="108" width="24" height="24" style={{ animationDelay: "-2.5s" }} />
        <rect className="a-flow" x="20" y="108" width="24" height="24" style={{ animationDelay: "-5s" }} />
      </g>
      <g className="still-only">
        <rect x="60" y="108" width="24" height="24" fill="var(--color-mark)" />
        <rect x="400" y="108" width="24" height="24" fill="var(--color-signal)" />
      </g>
      <circle className="a-pulse d-check" cx="260" cy="120" r="56" fill="var(--color-tint)" stroke="var(--color-docket)" strokeWidth="2.5" />
      <circle cx="260" cy="104" r="11" fill="none" stroke="var(--color-docket)" strokeWidth="2.5" />
      <path d="M238 142 C 243 124, 277 124, 282 142" fill="none" stroke="var(--color-docket)" strokeWidth="2.5" />
    </>
  )
}
