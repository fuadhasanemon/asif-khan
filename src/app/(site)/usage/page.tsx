import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { Bars, number, Tile } from "@/components/admin/StatsParts"
import { SectionHead } from "@/components/sections/SectionHead"
import { dayLabel, readPublicUsage, USAGE_DAYS } from "@/lib/stats/public"

const intro = `How this website was used in the last ${USAGE_DAYS} days.`

export const metadata: Metadata = { title: "Site usage", description: intro, alternates: { canonical: "/usage" } }

export default function UsagePage() {
  return (
    <section id="usage" className="section first page-top" aria-labelledby="usage-h">
      <div className="wrap">
        <SectionHead id="usage" title="Site usage" intro={intro} level={1} />
        <Suspense fallback={<p>Loading…</p>}>
          <Usage />
        </Suspense>
      </div>
    </section>
  )
}

async function Usage() {
  await connection()
  const u = await readPublicUsage(new Date().getTime())
  return (
    <div className="usage">
      <dl className="stats-tiles">
        <Tile label="Visitors" value={u.visitors} />
        <Tile label="Page views" value={u.views} />
      </dl>
      <Bars title="Page views per day" bars={u.days.map((d) => ({ key: d.t, label: dayLabel(d.t), value: d.views, tip: `${number(d.views)} ${d.views === 1 ? "view" : "views"}` }))} />
      {u.pages.length ? (
        <section className="stats-block">
          <h2 className="admin-h2">Most viewed pages</h2>
          <table className="stats-table">
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col" className="num">Views</th>
              </tr>
            </thead>
            <tbody>
              {u.pages.map((p) => (
                <tr key={p.path}>
                  <td>
                    <Link href={p.path}>{p.name}</Link>
                    <span className="stats-share" style={{ width: `${(p.views / u.pages[0]!.views) * 100}%` }} />
                  </td>
                  <td className="num">{number(p.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      <p className="admin-help stats-foot">Counting began on December 25, 2026. Known bots are left out. This site sets no tracking cookie and does not show anyone&apos;s visits here, only totals.</p>
    </div>
  )
}
