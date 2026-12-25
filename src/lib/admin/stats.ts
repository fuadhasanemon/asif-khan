import "server-only"
import { access, constants, open } from "node:fs/promises"
import { join } from "node:path"

/** Where scripts/setup-analytics.sh writes the nightly GoAccess reports. */
const statsDir = () => process.env.STATS_DIR || "/var/www/stats"

/** This site's own report. */
export const DEFAULT_STATS_SITE = "asifkhan.net"

/** A plain domain name, so the name can never lead outside the reports folder. */
export const isStatsSite = (site: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(site)

export type StatsReport = { ok: true; html: Buffer; updated: Date } | { ok: false; reason: "missing" | "unreadable" }

/** The GoAccess report for one site: a single, self-contained HTML file. */
export async function readStatsReport(site: string): Promise<StatsReport> {
  if (!isStatsSite(site)) return { ok: false, reason: "missing" }
  try {
    const file = await open(join(/* turbopackIgnore: true */ statsDir(), site, "index.html"))
    try {
      return { ok: true, html: await file.readFile(), updated: (await file.stat()).mtime }
    } finally {
      await file.close()
    }
  } catch (e) {
    return { ok: false, reason: (e as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unreadable" }
  }
}

export const hasStatsReport = (site: string) =>
  access(join(/* turbopackIgnore: true */ statsDir(), site, "index.html"), constants.R_OK).then(() => true, () => false)
