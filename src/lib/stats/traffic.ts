import "server-only"
import { readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { serverTraffic, type ServerTraffic } from "@/lib/admin/goaccess"
import { DAY } from "@/lib/stats/summary"
import { visitsDir } from "@/lib/stats/visits"

export const TRAFFIC_PATH = "/traffic"
export const TRAFFIC_TITLE = "All Traffic and Visitors"

/** Operators of well-known crawlers. Any program can put any text in its name, so only these are shown. */
const CRAWLERS: [operator: string, name: RegExp][] = [
  ["Google", /^(Googlebot|GoogleOther|Google-|GoogleWv|AdsBot-Google)/],
  ["Meta", /^(facebookexternalhit|facebot|meta-)/i],
  ["Apple", /^\(?Applebot/],
  ["Ahrefs", /^Ahrefs/],
  ["Moz", /^DotBot/],
  ["OpenAI", /^(GPTBot|OAI-SearchBot|ChatGPT-User)/],
  ["Censys", /^CensysInspect/],
  ["Baidu", /^Baiduspider/],
  ["Semrush", /^SemrushBot/],
  ["Microsoft Bing", /^bingbot/i],
  ["Amazon", /^Amazonbot/],
  ["Anthropic", /^(ClaudeBot|Claude-)/],
  ["Common Crawl", /^CCBot/],
  ["DuckDuckGo", /^DuckDuckBot/],
  ["Yandex", /^Yandex/],
]

export type PublicTraffic = {
  requests: number
  visitors: number
  botRequests: number
  bytes: number
  days: { t: number; requests: number }[]
  crawlers: { name: string; requests: number }[]
}

/**
 * The totals anyone may see: no addresses, places, networks, requested paths,
 * or names of the other websites in the same log.
 */
export function publicTraffic(t: ServerTraffic): PublicTraffic {
  const operators = new Map<string, number>()
  for (const b of t.botNames) {
    const operator = CRAWLERS.find(([, name]) => name.test(b.name))?.[0]
    if (operator) operators.set(operator, (operators.get(operator) ?? 0) + b.requests)
  }
  return {
    requests: t.requests,
    visitors: t.visitors,
    botRequests: t.bots.requests,
    bytes: t.bytes,
    // The report is built early in the day, so its last day is never complete.
    days: t.days.slice(0, -1).map((d) => ({ t: d.t, requests: d.requests })),
    crawlers: [...operators].map(([name, requests]) => ({ name, requests })).sort((a, b) => b.requests - a.requests).slice(0, 8),
  }
}

const WEEK = 7 * DAY
/** Weeks turn on Fridays at 03:00 UTC, after the nightly report of 02:15. */
const FIRST_WEEK = Date.UTC(2026, 11, 25, 3)
export const weekStart = (now: number) => FIRST_WEEK + Math.floor((now - FIRST_WEEK) / WEEK) * WEEK

export type WeeklyTraffic = PublicTraffic & { updated: number }

const snapshot = () => {
  const dir = visitsDir()
  return dir ? join(/* turbopackIgnore: true */ dir, "public-traffic.json") : null
}

let last: WeeklyTraffic | undefined

/**
 * The public totals, taken from the nightly report once a week: by the first
 * visit after the week turns. The copy on disk keeps them the same across
 * deploys. When there is no report to read, the older totals stay.
 */
export async function weeklyTraffic(now: number): Promise<WeeklyTraffic | null> {
  const file = snapshot()
  last ??= file ? await readFile(file, "utf8").then((s) => JSON.parse(s) as WeeklyTraffic).catch(() => undefined) : undefined
  if (last && last.updated >= weekStart(now)) return last
  const report = await serverTraffic()
  if (!report || report.days.length < 2) return last ?? null
  last = { ...publicTraffic(report), updated: now }
  if (file) {
    const part = `${file}.${process.pid}`
    await writeFile(part, JSON.stringify(last), { mode: 0o600 })
      .then(() => rename(part, file))
      .catch((e: Error) => console.error("Public traffic totals not saved:", e.message))
  }
  return last
}
