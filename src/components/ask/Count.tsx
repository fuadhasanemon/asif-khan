import { SEATS } from "./seats"

/** Shown while an answer is on its way: the 47 seats being counted. */
export const Count = () => (
  <svg className="chat-count" viewBox="-108 -108 216 116" aria-hidden="true">
    {SEATS.map((s, i) => (
      <circle key={i} cx={(s.x * 100).toFixed(1)} cy={(s.y * 100).toFixed(1)} r="6.2" style={{ animationDelay: `${i * 18}ms` }} />
    ))}
  </svg>
)
