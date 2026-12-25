import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { AutoRefresh } from "@/components/admin/AutoRefresh"
import { adminEnabled, isSignedIn } from "@/lib/admin/session"
import { DEFAULT_STATS_SITE, hasStatsReport } from "@/lib/admin/stats"
import { locationReady } from "@/lib/stats/location"
import { HOUR, RANGES, rangeFor, rangeStart, summarize, type Range, type Row } from "@/lib/stats/summary"
import { KEEP_DAYS, readVisits, visitsDir } from "@/lib/stats/visits"

export const metadata: Metadata = { title: "Visitor statistics" }

export default function StatsPage({ searchParams }: PageProps<"/admin/stats">) {
  return (
    <Suspense fallback={<p className="admin-muted">Loading…</p>}>
      <Stats searchParams={searchParams} />
    </Suspense>
  )
}

const number = (n: number) => n.toLocaleString("en")

function ago(t: number, now: number) {
  const minutes = Math.floor((now - t) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`
  return `${Math.floor(minutes / 1440)} days ago`
}

function barLabel(t: number, range: Range) {
  const d = new Date(t)
  if (range.step === HOUR) return `${d.toISOString().slice(11, 16)} UTC`
  const day = d.toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })
  return range.key === "52w" ? `Week from ${day}` : day
}

async function Stats({ searchParams }: Pick<PageProps<"/admin/stats">, "searchParams">) {
  await connection()
  if (!adminEnabled() || !(await isSignedIn())) return <LoginForm next="stats" />

  const range = rangeFor((await searchParams).range)
  const now = new Date().getTime()
  const [visits, located, oldReport] = await Promise.all([readVisits(rangeStart(range, now)), locationReady(), hasStatsReport(DEFAULT_STATS_SITE)])
  const s = summarize(visits, range, now)

  return (
    <>
      <AutoRefresh seconds={30} />
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link>
      </p>
      <h1 className="admin-h1">Visitor statistics</h1>
      <p className="admin-muted">Updates by itself every 30 seconds. Known bots are left out.</p>
      {!visitsDir() ? <p className="admin-note is-warn">Visits are not being recorded: VISITS_DIR is not set on this server. See ANALYTICS.md.</p> : null}
      {!located ? <p className="admin-note is-warn">Locations are off: the location database is missing on this server. See ANALYTICS.md.</p> : null}

      <nav className="stats-ranges" aria-label="Period">
        {RANGES.map((r) => (
          <Link key={r.key} href={`/admin/stats?range=${r.key}`} aria-current={r.key === range.key ? "page" : undefined}>
            {r.label}
          </Link>
        ))}
      </nav>

      <dl className="stats-tiles">
        <Tile label="Unique visitors" value={s.visitors} />
        <Tile label="Page views" value={s.views} />
        <Tile label="Countries" value={s.countries} />
        <Tile label="Active in the last 5 minutes" value={s.activeNow} />
      </dl>

      <Bars bars={s.bars} range={range} />

      <Ranking title="Where visitors are" column="Location" rows={s.places} empty="No visits in this period yet." />

      <section className="stats-block">
        <h2 className="admin-h2">Latest visitors</h2>
        <p className="admin-help">Each row is one unique visitor: one browser on one internet connection.</p>
        {s.latest.length ? (
          <div className="stats-scroll" tabIndex={0} role="region" aria-label="Latest visitors">
            <table className="stats-table">
              <thead>
                <tr>
                  <th scope="col">Location</th>
                  <th scope="col">Network</th>
                  <th scope="col">Device</th>
                  <th scope="col">Came from</th>
                  <th scope="col">Pages</th>
                  <th scope="col" className="num">Views</th>
                  <th scope="col">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {s.latest.slice(0, 25).map((v) => (
                  <tr key={v.id}>
                    <td>{v.place}</td>
                    <td>{v.network ?? "Unknown"}</td>
                    <td>{v.device}</td>
                    <td>{v.from ?? "Direct"}</td>
                    <td className="stats-pages">
                      {v.pages.slice(0, 3).join(", ")}
                      {v.pages.length > 3 ? `, and ${v.pages.length - 3} more` : ""}
                    </td>
                    <td className="num">{number(v.views)}</td>
                    <td className="stats-when">{ago(v.last, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-muted">No visits in this period yet.</p>
        )}
        {s.latest.length > 25 ? <p className="admin-help">Showing the latest 25 of {number(s.latest.length)}.</p> : null}
      </section>

      <Ranking title="Pages" column="Page" rows={s.pages} empty="No visits in this period yet." />
      <Ranking title="Networks" column="Internet provider or organization" rows={s.networks} empty="No networks known in this period yet." />
      <Ranking title="Came from" column="Website" rows={s.sources} empty="No links from other websites in this period yet." />

      <p className="admin-help stats-foot">
        Locations are estimates from the internet address and can be wrong, most of all for phones and VPNs. The address itself is not stored.
        Visits are kept for {KEEP_DAYS} days. <a href="https://db-ip.com">IP Geolocation by DB-IP</a>.
        {oldReport ? (
          <>
            {" "}
            Earlier visits are in the <a href={`/admin/stats/${DEFAULT_STATS_SITE}`}>server log report</a>.
          </>
        ) : null}
      </p>
    </>
  )
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{number(value)}</dd>
    </div>
  )
}

function Bars({ bars, range }: { bars: { t: number; visitors: number; views: number }[]; range: Range }) {
  const top = Math.max(1, ...bars.map((b) => b.visitors))
  const unit = range.step === HOUR ? "hour" : range.key === "52w" ? "week" : "day"
  return (
    <section className="stats-block">
      <h2 className="admin-h2">Unique visitors per {unit}</h2>
      <div className="stats-plot">
        <span className="stats-top">{number(top)}</span>
        <ol className="stats-bars" aria-label={`Unique visitors per ${unit}`}>
          {bars.map((b, i) => {
            const text = `${barLabel(b.t, range)}: ${number(b.visitors)} ${b.visitors === 1 ? "visitor" : "visitors"}, ${number(b.views)} ${b.views === 1 ? "view" : "views"}`
            return (
              <li key={b.t} className={i > bars.length / 2 ? "is-right" : undefined}>
                <span className="stats-bar" style={{ height: `${(b.visitors / top) * 100}%` }} />
                <span className="stats-tip">{text}</span>
              </li>
            )
          })}
        </ol>
      </div>
      <p className="stats-axis" aria-hidden>
        <span>{barLabel(bars[0]!.t, range)}</span>
        <span>{barLabel(bars[bars.length - 1]!.t, range)}</span>
      </p>
    </section>
  )
}

function Ranking({ title, column, rows, empty }: { title: string; column: string; rows: Row[]; empty: string }) {
  const shown = rows.slice(0, 20)
  const top = shown[0]?.visitors ?? 1
  return (
    <section className="stats-block">
      <h2 className="admin-h2">{title}</h2>
      {shown.length ? (
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">{column}</th>
              <th scope="col" className="num">Visitors</th>
              <th scope="col" className="num">Views</th>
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
                <td className="num">{number(r.views)}</td>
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
