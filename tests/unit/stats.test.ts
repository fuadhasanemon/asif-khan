import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { parseGoAccess } from "@/lib/admin/goaccess"
import { isStatsSite } from "@/lib/admin/stats"
import { locate } from "@/lib/stats/location"
import { addressBytes } from "@/lib/stats/mmdb"
import { DAY, HOUR, RANGES, rangeFor, summarize, type Visit } from "@/lib/stats/summary"
import { publicTraffic, weekStart } from "@/lib/stats/traffic"
import { isBot, readVisits, recordVisit } from "@/lib/stats/visits"

// Sample databases from https://github.com/maxmind/MaxMind-DB/tree/main/test-data
vi.stubEnv("GEOIP_DIR", join(__dirname, "fixtures/geoip"))

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0 Safari/537.36"
const NOW = Date.parse("2026-12-25T12:30:00Z")

describe("location lookup", () => {
  it("parses addresses", () => {
    expect(addressBytes("1.2.3.4")).toEqual([1, 2, 3, 4])
    expect(addressBytes("::ffff:1.2.3.4")).toEqual([1, 2, 3, 4])
    expect(addressBytes("2001:db8::1")).toEqual([0x20, 1, 0xd, 0xb8, ...Array(11).fill(0), 1])
    expect(addressBytes("::")).toEqual(Array(16).fill(0))
    expect(addressBytes("nope")).toBeNull()
  })
  it("finds the place and network", async () => {
    expect(await locate("81.2.69.142")).toMatchObject({ country: "GB", region: "England", city: "London" })
    expect(await locate("1.128.0.0")).toMatchObject({ network: "Telstra Pty Ltd" })
    expect(await locate("127.0.0.1")).toEqual({})
  })
})

describe("recording visits", () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "visits-"))
    vi.stubEnv("VISITS_DIR", dir)
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it("stores no address, keeps visitors apart, removes old files", async () => {
    await writeFile(join(dir, "2024-01-01.jsonl"), "{}\n")
    const view = { ip: "81.2.69.142", agent: CHROME, path: "/" }
    expect(await recordVisit(view, NOW)).toBe(true)
    await recordVisit({ ...view, path: "/publications" }, NOW + 1000)
    await recordVisit({ ...view, ip: "81.2.69.143" }, NOW + 2000)
    expect((await readdir(dir)).sort()).toEqual(["2026-12-25.jsonl", "key"])
    const raw = await readFile(join(dir, "2026-12-25.jsonl"), "utf8")
    expect(raw).not.toContain("81.2.69")
    expect(raw).not.toContain("Windows")

    await writeFile(join(dir, "2026-12-25.jsonl"), raw + '{"t":17')
    const visits = await readVisits(NOW - DAY)
    expect(visits).toHaveLength(3)
    expect(new Set(visits.map((v) => v.v)).size).toBe(2)
    expect(visits[0]).toMatchObject({ city: "London", device: "Computer" })
  })
  it("skips bots, missing addresses and floods", async () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true)
    expect(await recordVisit({ ip: "81.2.69.142", agent: "", path: "/" }, NOW)).toBe(false)
    expect(await recordVisit({ ip: "", agent: CHROME, path: "/" }, NOW)).toBe(false)
    const flood = []
    for (let i = 0; i < 70; i++) flood.push(await recordVisit({ ip: "2.125.160.216", agent: `${CHROME} ${i}`, path: "/" }, NOW + 5 * DAY))
    expect(flood.filter(Boolean)).toHaveLength(60)
  })
  it("records nothing without a folder", async () => {
    vi.stubEnv("VISITS_DIR", "")
    expect(await recordVisit({ ip: "81.2.69.142", agent: CHROME, path: "/" }, NOW)).toBe(false)
    expect(await readVisits(0)).toEqual([])
  })
})

describe("summary", () => {
  const visit = (v: string, t: number, more: Partial<Visit> = {}): Visit => ({ v, t, path: "/", device: "Phone", ...more })
  const dhaka = { city: "Dhaka", region: "Dhaka Division", country: "BD" }

  it("counts people once and views every time", () => {
    const s = summarize(
      [
        visit("a", NOW - 2 * DAY, { ...dhaka, from: "scholar.google.com" }),
        visit("a", NOW - 60_000, { ...dhaka, path: "/cv" }),
        visit("b", NOW - HOUR, { country: "US" }),
        visit("c", NOW - 10 * DAY),
      ],
      rangeFor("7d"),
      NOW,
    )
    expect(s).toMatchObject({ visitors: 2, views: 3, activeNow: 1, countries: 2 })
    expect(s.places).toEqual([
      { name: "Dhaka, Dhaka Division, Bangladesh", visitors: 1, views: 2 },
      { name: "United States", visitors: 1, views: 1 },
    ])
    expect(s.latest[0]).toMatchObject({ id: "a", from: "scholar.google.com", pages: ["/", "/cv"], views: 2 })
    expect(s.bars.map((b) => b.visitors)).toEqual([0, 0, 0, 0, 1, 0, 2])
  })
  it("puts a view from this moment in the last bar of every range", () => {
    for (const range of RANGES) {
      const { bars } = summarize([visit("a", NOW)], range, NOW)
      expect(bars).toHaveLength(range.steps)
      expect(bars.at(-1)!.visitors).toBe(1)
    }
  })
})

describe("GoAccess report", () => {
  it("reads totals, days, bots and places", async () => {
    const t = parseGoAccess(await readFile(join(__dirname, "../e2e/fixtures/stats/asifkhan.net/index.html"), "utf8"))!
    expect(t).toMatchObject({ requests: 1234, visitors: 321, notFound: 55, bytes: 1433710264, bots: { visitors: 121, requests: 334 } })
    expect(t.days.map((d) => [new Date(d.t).toISOString().slice(0, 10), d.visitors])).toEqual([["2026-12-06", 21], ["2026-12-07", 300]])
    expect(t.botNames.map((b) => b.name)).toEqual(["bingbot/2.0", "Googlebot/2.1"])
    expect(t.software.map((b) => b.name)).toEqual(["Chrome"])
    expect(t.countries[0]).toMatchObject({ name: "Bangladesh", visitors: 7 })
    expect(t.networks[0]!.name).toBe("DigitalOcean, LLC")
  })
  it("gives nothing for other files", () => {
    expect(parseGoAccess("<h1>Hello</h1>")).toBeNull()
    expect(parseGoAccess("<script>var json_data={broken</script>")).toBeNull()
    expect(parseGoAccess("<script>var json_data={}</script>")).toMatchObject({ requests: 0, days: [] })
  })
})

describe("server log report names", () => {
  it("accepts domains only", () => {
    expect(isStatsSite("asifkhan.net")).toBe(true)
    for (const bad of ["", "..", "../x.net", "a/b.net", ".net", "a..net", "asifkhan.net/..", "/etc/x.y"]) expect(isStatsSite(bad)).toBe(false)
  })
})

describe("public traffic totals", () => {
  const FIXTURE = join(__dirname, "../e2e/fixtures/stats/asifkhan.net/index.html")
  it("holds totals and well-known crawlers only", async () => {
    const t = parseGoAccess(await readFile(FIXTURE, "utf8"))!
    t.botNames.push({ name: "visit-my-shop.example/1.0", visitors: 9, requests: 999, bytes: 0 })
    const p = publicTraffic(t)
    expect(p).toMatchObject({ requests: 1234, visitors: 321, botRequests: 334, bytes: 1433710264 })
    expect(p.crawlers).toEqual([{ name: "Google", requests: 300 }, { name: "Microsoft Bing", requests: 34 }])
    // The last day of a report is not complete.
    expect(p.days).toEqual([{ t: Date.UTC(2026, 11, 6), requests: 234 }])
    expect(JSON.stringify(p)).not.toMatch(/Bangladesh|DigitalOcean|example/)
  })
  it("turns the week every seven days", () => {
    const first = Date.UTC(2026, 11, 25, 3)
    expect(weekStart(NOW)).toBe(first)
    expect(weekStart(first + 7 * DAY - 1)).toBe(first)
    expect(weekStart(first + 7 * DAY)).toBe(first + 7 * DAY)
  })
  it("keeps the figures for a week, across restarts, and when the report is gone", async () => {
    const dir = await mkdtemp(join(tmpdir(), "traffic-"))
    const report = join(dir, "asifkhan.net/index.html")
    vi.stubEnv("VISITS_DIR", dir)
    vi.stubEnv("STATS_DIR", dir)
    await mkdir(join(dir, "asifkhan.net"))
    const html = await readFile(FIXTURE, "utf8")
    const at = async (now: number) => {
      vi.resetModules()
      return (await (await import("@/lib/stats/traffic")).weeklyTraffic(now))?.requests
    }
    await writeFile(report, html)
    expect(await at(NOW)).toBe(1234)
    await writeFile(report, html.replace('"total_requests":1234', '"total_requests":5678'))
    await utimes(report, new Date(), new Date(NOW + DAY))
    expect(await at(NOW + DAY)).toBe(1234)
    expect(await at(NOW + 7 * DAY)).toBe(5678)
    await rm(report)
    expect(await at(NOW + 14 * DAY)).toBe(5678)
    await rm(dir, { recursive: true })
  })
})
