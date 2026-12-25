import type { Metadata } from "next"
import { cacheLife } from "next/cache"
import { Suspense } from "react"

import { Bars, number, size, Tile } from "@/components/admin/StatsParts"
import { SectionHead } from "@/components/sections/SectionHead"
import { TRAFFIC_PATH, TRAFFIC_TITLE, weeklyTraffic } from "@/lib/stats/traffic"

const intro = "Requests to the server behind this website, updated every seven days."

export const metadata: Metadata = { title: TRAFFIC_TITLE, description: intro, alternates: { canonical: TRAFFIC_PATH } }

export default function TrafficPage() {
  return (
    <section id="traffic" className="section first page-top" aria-labelledby="traffic-h">
      <div className="wrap">
        <SectionHead id="traffic" title={TRAFFIC_TITLE} intro={intro} level={1} />
        <Suspense fallback={<p className="traffic-wait">Loading…</p>}>
          <Traffic />
        </Suspense>
      </div>
    </section>
  )
}

const day = (t: number) => new Date(t).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })
const longDay = (t: number) => new Date(t).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

/**
 * Part of the prerendered page, so it opens complete, also when followed as a
 * link. Checked for a new week every hour. Without figures (a build on another
 * machine, say) nothing is kept, and each request asks again.
 */
async function Traffic() {
  "use cache"
  const t = await weeklyTraffic(new Date().getTime())
  if (!t) {
    cacheLife("seconds")
    return <p className="traffic-wait">The figures are not available at the moment.</p>
  }
  cacheLife({ stale: 300, revalidate: 3600 })
  const first = t.days[0]!
  const last = t.days[t.days.length - 1]!
  const top = Math.max(1, ...t.crawlers.map((c) => c.requests))
  return (
    <div className="traffic">
      <p className="traffic-note">
        Since {longDay(first.t)}, automated traffic included. The server also hosts other websites, and its log counts them together. Last updated {longDay(t.updated)}.
      </p>
      <dl className="stats-tiles">
        <Tile label="Requests" value={t.requests} />
        <Tile label="Requests from known bots" value={t.botRequests} />
        <Tile label="Unique visitors, bots included" value={t.visitors} />
        <Tile label="Data sent" value={size(t.bytes)} />
      </dl>
      <Bars title={`Requests per day, ${day(first.t)} to ${day(last.t)}`} bars={t.days.map((d) => ({ key: d.t, label: day(d.t), value: d.requests, tip: `${number(d.requests)} requests` }))} />
      {t.crawlers.length ? (
        <section className="stats-block">
          <h2 className="admin-h2">Requests by known crawlers</h2>
          <table className="stats-table">
            <thead>
              <tr>
                <th scope="col">Operator</th>
                <th scope="col" className="num">Requests</th>
              </tr>
            </thead>
            <tbody>
              {t.crawlers.map((c) => (
                <tr key={c.name}>
                  <td>
                    {c.name}
                    <span className="stats-share" style={{ width: `${(c.requests / top) * 100}%` }} />
                  </td>
                  <td className="num">{number(c.requests)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      <p className="admin-help stats-foot">
        A visitor here is one address and browser on one day, so someone who returns on another day counts again, and many are bots that do not say so. Crawlers are listed by the name they give.
      </p>
    </div>
  )
}
