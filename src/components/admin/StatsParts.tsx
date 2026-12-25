import Link from "next/link"

export const number = (n: number) => n.toLocaleString("en")

const UNITS = ["B", "KB", "MB", "GB", "TB"]
export function size(bytes: number) {
  const i = bytes < 1 ? 0 : Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), UNITS.length - 1)
  return `${(bytes / 1024 ** i).toLocaleString("en", { maximumFractionDigits: i < 2 ? 0 : i === 2 ? 1 : 2 })} ${UNITS[i]}`
}

export function StatsTabs({ current }: { current: "people" | "server" }) {
  return (
    <nav className="stats-ranges" aria-label="Statistics">
      <Link href="/admin/stats" aria-current={current === "people" ? "page" : undefined}>
        People, live
      </Link>
      <Link href="/admin/stats/server" aria-current={current === "server" ? "page" : undefined}>
        All traffic and bots
      </Link>
    </nav>
  )
}

export function Tile({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{typeof value === "number" ? number(value) : value}</dd>
    </div>
  )
}

/** Columns for one series; the exact numbers of each are in its tooltip. */
export function Bars({ title, bars }: { title: string; bars: { key: number; label: string; value: number; tip: string }[] }) {
  const top = Math.max(1, ...bars.map((b) => b.value))
  return (
    <section className="stats-block">
      <h2 className="admin-h2">{title}</h2>
      <div className="stats-plot">
        <span className="stats-top">{number(top)}</span>
        <ol className="stats-bars" aria-label={title}>
          {bars.map((b, i) => (
            <li key={b.key} className={i > bars.length / 2 ? "is-right" : undefined}>
              <span className="stats-bar" style={{ height: `${(b.value / top) * 100}%` }} />
              <span className="stats-tip">
                {b.label}: {b.tip}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="stats-axis" aria-hidden>
        <span>{bars[0]?.label}</span>
        <span>{bars[bars.length - 1]?.label}</span>
      </p>
    </section>
  )
}

type RankingRow = { name: string; visitors: number; more: string[] }

/** A table ranked by visitors. `more` fills the columns after Visitors. */
export function Ranking({ title, note, columns, rows, empty, limit = 20 }: { title: string; note?: string; columns: string[]; rows: RankingRow[]; empty: string; limit?: number }) {
  const shown = rows.slice(0, limit)
  const top = Math.max(1, ...shown.map((r) => r.visitors))
  const [name, ...rest] = columns
  return (
    <section className="stats-block">
      <h2 className="admin-h2">{title}</h2>
      {note ? <p className="admin-help">{note}</p> : null}
      {shown.length ? (
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">{name}</th>
              {rest.map((c) => (
                <th key={c} scope="col" className="num">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.name}>
                <td>
                  {r.name}
                  <span className="stats-share" style={{ width: `${(r.visitors / top) * 100}%` }} />
                </td>
                <td className="num">{number(r.visitors)}</td>
                {r.more.map((m, i) => (
                  <td key={i} className="num">{m}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="admin-muted">{empty}</p>
      )}
      {rows.length > shown.length ? <p className="admin-help">Showing the top {shown.length} of {number(rows.length)}.</p> : null}
    </section>
  )
}
