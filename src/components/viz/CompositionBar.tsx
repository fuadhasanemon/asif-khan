import type { PubTypeT } from "@/lib/schemas"

export type Segment = { type: PubTypeT; label: string; n: number }

type Props = {
  segments: Segment[]
  filter: PubTypeT | "all"
  onPick?: (type: PubTypeT) => void
}

/** The strip shows the distribution. Separate buttons keep every label readable. */
export function CompositionBar({ segments, filter, onPick }: Props) {
  return (
    <div className="composition">
      <div className="composition-track" aria-hidden="true">
        {segments.filter((segment) => segment.n > 0).map((segment) => (
          <span
            key={segment.type}
            className={`seg-bar segment-${segment.type}`}
            style={{ flexGrow: segment.n }}
          />
        ))}
      </div>
      <div className="composition-filters" role="group" aria-label="Filter publications by type">
        {segments.map((segment) => (
          <button
            key={segment.type}
            type="button"
            className={`composition-filter segment-${segment.type}`}
            aria-pressed={filter === segment.type}
            onClick={onPick ? () => onPick(segment.type) : undefined}
          >
            <span className="composition-swatch" aria-hidden="true" />
            <span>{segment.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
