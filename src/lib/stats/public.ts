import "server-only"

import { publicationBySlug } from "@/lib/content"
import { DAY, rangeFor, rangeStart, summarize, type Visit } from "@/lib/stats/summary"
import { readVisits } from "@/lib/stats/visits"

/** A page is named only once it has this many views, so no single visit shows. */
const MIN_VIEWS = 5

const PAGE_NAMES: Record<string, string> = { "/": "Home", "/publications": "All publications" }
const pageName = (path: string) => PAGE_NAMES[path] ?? publicationBySlug.get(path.replace("/publications/", ""))?.title

export type PublicUsage = { visitors: number; views: number; days: { t: number; views: number }[]; pages: { name: string; path: string; views: number }[] }

/**
 * Totals for the public page. It leaves out locations, networks, referring
 * websites, single visitors, and the CV pages.
 */
export function publicUsage(all: Visit[], now: number): PublicUsage {
  const s = summarize(all.filter((v) => pageName(v.path)), rangeFor("30d"), now)
  return {
    visitors: s.visitors,
    views: s.views,
    days: s.bars.map((b) => ({ t: b.t, views: b.views })),
    pages: s.pages
      .filter((p) => p.views >= MIN_VIEWS)
      .sort((a, b) => b.views - a.views)
      .slice(0, 10)
      .map((p) => ({ name: pageName(p.name)!, path: p.name, views: p.views })),
  }
}

const REFRESH = 5 * 60_000
let last: { at: number; usage: Promise<PublicUsage> } | undefined

/** Worked out at most every five minutes, however often the page is opened. */
export function readPublicUsage(now: number): Promise<PublicUsage> {
  if (!last || now - last.at > REFRESH) {
    const usage = readVisits(rangeStart(rangeFor("30d"), now)).then((v) => publicUsage(v, now))
    last = { at: now, usage }
    usage.catch(() => (last = undefined))
  }
  return last.usage
}

export const dayLabel = (t: number) => new Date(t).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })
export const USAGE_DAYS = (rangeFor("30d").steps * rangeFor("30d").step) / DAY
