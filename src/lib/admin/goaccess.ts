import "server-only"
import { stat } from "node:fs/promises"
import { cache } from "react"

import { DEFAULT_STATS_SITE, readStatsReport } from "@/lib/admin/stats"

/** One line of a GoAccess panel. */
export type TrafficRow = { name: string; visitors: number; requests: number; bytes: number }
export type ServerTraffic = {
  from: string
  to: string
  updated: string
  requests: number
  visitors: number
  notFound: number
  bytes: number
  bots: { visitors: number; requests: number }
  /** Oldest first. `t` is the start of the day, UTC. */
  days: { t: number; visitors: number; requests: number; bytes: number }[]
  botNames: TrafficRow[]
  software: TrafficRow[]
  countries: TrafficRow[]
  networks: TrafficRow[]
  websites: TrafficRow[]
}

const START = "var json_data="

const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {})
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : [])
const count = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 120) : "")
const row = (r: Record<string, unknown>): TrafficRow => ({
  name: text(r.data),
  visitors: count(obj(r.visitors).count),
  requests: count(obj(r.hits).count),
  bytes: count(obj(r.bytes).count),
})
const byVisitors = (rows: TrafficRow[]) => rows.sort((a, b) => b.visitors - a.visitors || b.requests - a.requests)

/** Reads the numbers out of a GoAccess HTML report. Null when it holds none. */
export function parseGoAccess(html: string): ServerTraffic | null {
  const start = html.indexOf(START)
  const end = html.indexOf("</script>", start)
  if (start < 0 || end < 0) return null
  let data: Record<string, unknown>
  try {
    data = obj(JSON.parse(html.slice(start + START.length, end).trim().replace(/;$/, "")))
  } catch {
    return null
  }
  const general = obj(data.general)
  const panel = (name: string) => list(obj(data[name]).data)
  const days = panel("visitors").flatMap((d) => {
    const day = /^(\d{4})(\d{2})(\d{2})$/.exec(String(d.data))
    if (!day) return []
    const { visitors, requests, bytes } = row(d)
    return [{ t: Date.UTC(+day[1]!, +day[2]! - 1, +day[3]!), visitors, requests, bytes }]
  })
  const browsers = panel("browsers")
  const crawlers = browsers.find((b) => b.data === "Crawlers") ?? {}
  return {
    from: text(general.start_date),
    to: text(general.end_date),
    updated: text(general.date_time),
    requests: count(general.total_requests),
    visitors: count(general.unique_visitors),
    notFound: panel("status_codes").flatMap((s) => list(s.items)).filter((s) => text(s.data).startsWith("404")).reduce((n, s) => n + row(s).requests, 0),
    bytes: count(general.bandwidth),
    bots: row(crawlers),
    days: days.sort((a, b) => a.t - b.t),
    botNames: byVisitors(list(crawlers.items).map(row)),
    software: byVisitors(browsers.filter((b) => b !== crawlers).map(row)),
    // Countries come as "NL The Netherlands", networks as "14061: DigitalOcean, LLC".
    countries: byVisitors(panel("geolocation").flatMap((c) => list(c.items)).map(row).map((r) => ({ ...r, name: r.name.replace(/^[A-Z]{2} /, "") }))),
    networks: byVisitors(panel("asn").map(row).map((r) => ({ ...r, name: r.name.replace(/^\d+: /, "") }))),
    websites: byVisitors(panel("referring_sites").map(row)),
  }
}

let last: { updated: number; traffic: ServerTraffic | null } | undefined

/** This site's report, parsed again only when the nightly job has replaced it. */
export const serverTraffic = cache(async (): Promise<ServerTraffic | null> => {
  const report = await readStatsReport(DEFAULT_STATS_SITE)
  if (!report.ok) return null
  if (last?.updated !== report.updated.getTime())
    last = { updated: report.updated.getTime(), traffic: parseGoAccess(report.html.toString("utf8")) }
  return last.traffic
})

/**
 * Without its own log, the site's report is built from the log that every
 * website on the server shares (scripts/setup-analytics.sh).
 */
export const sharesServerLog = () =>
  stat(/* turbopackIgnore: true */ `/var/log/nginx/${DEFAULT_STATS_SITE}.access.log`).then(() => false, () => true)
