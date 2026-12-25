import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { AutoRefresh } from "@/components/admin/AutoRefresh"
import { Bars, number, Ranking, size, StatsTabs, Tile } from "@/components/admin/StatsParts"
import { serverTraffic } from "@/lib/admin/goaccess"
import { adminEnabled, isSignedIn } from "@/lib/admin/session"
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

const rows = (list: Row[]) => list.map((r) => ({ name: r.name, visitors: r.visitors, more: [number(r.views)] }))
const plural = (n: number, word: string) => `${number(n)} ${word}${n === 1 ? "" : "s"}`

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
  const [visits, located, traffic] = await Promise.all([readVisits(rangeStart(range, now)), locationReady(), serverTraffic()])
  const s = summarize(visits, range, now)

  return (
    <>
      <AutoRefresh seconds={30} />
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link>
      </p>
      <h1 className="admin-h1">Visitor statistics</h1>
      <StatsTabs current="people" />
      <p className="admin-muted">People who opened this website, counted since December 25, 2026. Updates by itself every 30 seconds. Known bots are left out.</p>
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

      {traffic ? (
        <p className="admin-note stats-more">
          All server traffic, bots included, {traffic.from} to {traffic.to}: {number(traffic.requests)} requests, {number(traffic.visitors)} unique visitors, {size(traffic.bytes)} sent.{" "}
          <Link href="/admin/stats/server">See all traffic and bots</Link>
        </p>
      ) : null}

      <Bars
        title={`Unique visitors per ${range.step === HOUR ? "hour" : range.key === "52w" ? "week" : "day"}`}
        bars={s.bars.map((b) => ({ key: b.t, label: barLabel(b.t, range), value: b.visitors, tip: `${plural(b.visitors, "visitor")}, ${plural(b.views, "view")}` }))}
      />

      <Ranking title="Where visitors are" columns={["Location", "Visitors", "Views"]} rows={rows(s.places)} empty="No visits in this period yet." />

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

      <Ranking title="Pages" columns={["Page", "Visitors", "Views"]} rows={rows(s.pages)} empty="No visits in this period yet." />
      <Ranking title="Networks" columns={["Internet provider or organization", "Visitors", "Views"]} rows={rows(s.networks)} empty="No networks known in this period yet." />
      <Ranking title="Came from" columns={["Website", "Visitors", "Views"]} rows={rows(s.sources)} empty="No links from other websites in this period yet." />

      <p className="admin-help stats-foot">
        Locations are estimates from the internet address and can be wrong, most of all for phones and VPNs. The address itself is not stored.
        Visits are kept for {KEEP_DAYS} days. <a href="https://db-ip.com">IP Geolocation by DB-IP</a>.
      </p>
    </>
  )
}
