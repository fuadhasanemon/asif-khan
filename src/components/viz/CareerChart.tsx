"use client"

import { useRef, useState, type PointerEvent } from "react"

import type { Role } from "@/lib/schemas"

export const AXIS_START = 2025
export const AXIS_END = 2027
const SPAN = AXIS_END - AXIS_START
// The unlabelled lead-in represents experience before the displayed window.
const LEAD_IN = 18
const pct = (year: number) => LEAD_IN + ((year - AXIS_START) / SPAN) * (100 - LEAD_IN)
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** 2025.25 → "Apr 2025" (role dates in experience.json are fractional years). */
export function monthLabel(year: number): string {
  const y = Math.floor(year)
  const m = Math.min(11, Math.max(0, Math.floor((year - y) * 12 + 1e-6)))
  return `${MONTHS[m]} ${y}`
}

export const activeAt = (roles: Role[], at: number) => roles.filter((r) => r.start <= at && at <= r.end)

type Props = {
  roles: Role[]
  open: string | null
  hot: string | null
  onSelect?: (id: string) => void
  onHover?: (id: string | null) => void
}

/**
 * Career chart: a five-year window. Earlier roles enter from its left edge.
 * Bars are buttons sharing selection/hover state with the timeline.
 *
 * Year guide: a vertical line follows the pointer across the tracks and
 * flags the month and how many roles were active then; active rows stay
 * strong, the rest recede. Focusing a bar moves the guide to that role's
 * start, so keyboard users get the same view of what overlapped.
 */
export function CareerChart({ roles, open, hot, onSelect, onHover }: Props) {
  const years = Array.from({ length: SPAN + 1 }, (_, i) => AXIS_START + i)
  const rowsRef = useRef<HTMLUListElement>(null)
  const [at, setAt] = useState<number | null>(null)

  function track(e: PointerEvent<HTMLUListElement>) {
    const t = rowsRef.current?.querySelector(".chart-track")?.getBoundingClientRect()
    if (!t || t.width === 0) return
    const f = (e.clientX - t.left) / t.width
    const scaled = (f * 100 - LEAD_IN) / (100 - LEAD_IN)
    setAt(scaled < 0 || scaled > 1 ? null : AXIS_START + scaled * SPAN)
  }

  const active = at === null ? null : new Set(activeAt(roles, at).map((r) => r.id))

  return (
    <figure className={`chart${at !== null ? " has-guide" : ""}`} data-reveal="" aria-labelledby="chart-caption">
      <figcaption id="chart-caption" className="sr">
        Roles on a timeline from {AXIS_START} to {AXIS_END}. Lines entering from the left represent earlier experience. Select a recent role to open it below.
      </figcaption>
      <div className="chart-axis" aria-hidden="true">
        {years.map((y, i) => (
          <span key={y} className={`tick${i % 2 ? " tick-odd" : ""}`} style={{ left: `${pct(y)}%` }}>
            {y}
          </span>
        ))}
      </div>
      <div className="chart-body">
        <ul className="chart-rows" ref={rowsRef} onPointerMove={track} onPointerLeave={() => setAt(null)}>
          {roles.map((r, i) => {
            const isOpen = open === r.id
            const earlier = r.start < AXIS_START
            const chartOnly = r.id === "du" || r.id === "professional-2024"
            const left = earlier ? 0 : pct(r.start)
            const right = r.end <= AXIS_START ? LEAD_IN : Math.min(100, pct(r.end))
            const width = Math.max(1.2, right - left)
            const state = active ? (active.has(r.id) ? " is-at" : " is-off") : ""
            const barClass = `chart-bar${isOpen ? " is-open" : ""}${r.ongoing ? " is-ongoing" : ""}${earlier ? " is-from-before" : ""}`
            return (
              <li key={r.id} className={`chart-row${hot === r.id ? " is-hot" : ""}${state}`}>
                <span className="chart-label">{r.shortLabel}{r.id === "du" ? <span className="chart-earlier"> · earlier</span> : null}</span>
                <span className="chart-track">
                  {chartOnly ? (
                    <span className={`${barClass} chart-context`} style={{ left: `${left}%`, width: `${width}%` }} title={`${r.title}, ${r.dates}`}>
                      <span className="chart-fill" aria-hidden="true" />
                      <span className="sr">{r.dates}</span>
                    </span>
                  ) : <button
                    type="button"
                    className={barClass}
                    style={{ left: `${left.toFixed(2)}%`, width: `${width.toFixed(2)}%` }}
                    aria-label={`${r.title}, ${r.organization}, ${r.dates}`}
                    aria-pressed={isOpen}
                    aria-controls={isOpen ? `role-${r.id}` : undefined}
                    data-delay={(0.1 + i * 0.08).toFixed(2)}
                    onClick={onSelect ? () => onSelect(r.id) : undefined}
                    onMouseEnter={onHover ? () => onHover(r.id) : undefined}
                    onMouseLeave={onHover ? () => onHover(null) : undefined}
                    onFocus={() => {
                      onHover?.(r.id)
                      setAt(Math.max(AXIS_START, r.start))
                    }}
                    onBlur={() => {
                      onHover?.(null)
                      setAt(null)
                    }}
                  >
                    <span className="chart-fill" aria-hidden="true" />
                  </button>}
                </span>
              </li>
            )
          })}
        </ul>
        {at !== null ? (
          <div className="chart-guide-layer" aria-hidden="true">
            <span className="chart-guide" style={{ left: `${pct(at)}%` }}>
              <span className="chart-flag">
                {monthLabel(at)}
                <span className="chart-flag-n">
                  {active!.size} {active!.size === 1 ? "role" : "roles"}
                </span>
              </span>
            </span>
          </div>
        ) : null}
      </div>
      <p className="chart-note">Lines entering from the left began before 2025.</p>
    </figure>
  )
}
