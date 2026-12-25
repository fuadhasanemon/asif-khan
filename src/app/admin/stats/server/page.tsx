import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { Bars, number, Ranking, size, StatsTabs, Tile } from "@/components/admin/StatsParts"
import { serverTraffic, sharesServerLog, type TrafficRow } from "@/lib/admin/goaccess"
import { adminEnabled, isSignedIn } from "@/lib/admin/session"
import { DEFAULT_STATS_SITE } from "@/lib/admin/stats"

export const metadata: Metadata = { title: "All traffic and bots" }

export default function ServerTrafficPage() {
  return (
    <Suspense fallback={<p className="admin-muted">Loading…</p>}>
      <Traffic />
    </Suspense>
  )
}

const rows = (list: TrafficRow[]) => list.map((r) => ({ name: r.name, visitors: r.visitors, more: [number(r.requests), size(r.bytes)] }))
const day = (t: number) => new Date(t).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })
const columns = (first: string) => [first, "Visitors", "Requests", "Sent"]

async function Traffic() {
  await connection()
  if (!adminEnabled() || !(await isSignedIn())) return <LoginForm next="stats" />
  const [t, shared] = await Promise.all([serverTraffic(), sharesServerLog()])

  return (
    <>
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link>
      </p>
      <h1 className="admin-h1">All traffic and bots</h1>
      <StatsTabs current="server" />
      {t ? (
        <>
          <p className="admin-muted">
            From the server&apos;s own log (GoAccess), {t.from} to {t.to}. Updated every night, last on {t.updated.slice(0, 16)} UTC.{" "}
            <a href={`/admin/stats/${DEFAULT_STATS_SITE}`}>Open the full GoAccess report</a>
          </p>
          {shared ? <p className="admin-help">Includes the other websites on this server, because they all write to the same log.</p> : null}

          <dl className="stats-tiles">
            <Tile label="Requests" value={t.requests} />
            <Tile label="Unique visitors, bots included" value={t.visitors} />
            <Tile label="Of these, known bots" value={t.bots.visitors} />
            <Tile label="Data sent" value={size(t.bytes)} />
          </dl>

          <Bars
            title="Unique visitors per day, bots included"
            bars={t.days.map((d) => ({ key: d.t, label: day(d.t), value: d.visitors, tip: `${number(d.visitors)} visitors, ${number(d.requests)} requests, ${size(d.bytes)}` }))}
          />

          <Ranking title="Known bots" note="Programs that give their name, such as search engines." columns={columns("Bot")} rows={rows(t.botNames)} empty="No known bots in this report." />
          <Ranking
            title="Browsers and other programs"
            note="Many bots pretend to be a normal browser, so these are not all people."
            columns={columns("Program")}
            rows={rows(t.software)}
            empty="Nothing in this report."
          />
          <Ranking title="Countries" columns={columns("Country")} rows={rows(t.countries)} empty="No locations in this report." />
          <Ranking title="Networks" note="Hosting companies here, such as Google Cloud or DigitalOcean, are mostly bots." columns={columns("Internet provider or organization")} rows={rows(t.networks)} empty="No networks in this report." />
          <Ranking title="Came from" note="Includes moving from page to page within a website." columns={columns("Website")} rows={rows(t.websites)} empty="No links in this report." />

          <p className="admin-help stats-foot">
            A visitor here is one address and browser on one day, so someone who returns on another day counts again. {number(t.notFound)} requests were for pages that do not exist, mostly bots looking for
            weak spots. Setup keeps the server&apos;s log for 90 days; older days then drop out of this report.
          </p>
        </>
      ) : (
        <p className="admin-note is-warn">There is no GoAccess report on this server that the website can read. See ANALYTICS.md.</p>
      )}
    </>
  )
}
