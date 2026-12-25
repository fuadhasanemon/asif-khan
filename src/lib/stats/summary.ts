/** Turns page views into the numbers on the statistics page. */
export type Visit = {
  t: number
  /** Visitor: a keyed hash, never an address. */
  v: string
  path: string
  from?: string
  device: string
  country?: string
  region?: string
  city?: string
  network?: string
}

export const HOUR = 3600_000
export const DAY = 24 * HOUR

export const RANGES = [
  { key: "24h", label: "24 hours", steps: 24, step: HOUR },
  { key: "7d", label: "7 days", steps: 7, step: DAY },
  { key: "30d", label: "30 days", steps: 30, step: DAY },
  { key: "90d", label: "90 days", steps: 90, step: DAY },
  { key: "52w", label: "52 weeks", steps: 52, step: 7 * DAY },
] as const
export type Range = (typeof RANGES)[number]
export const rangeFor = (key: unknown): Range => RANGES.find((r) => r.key === key) ?? RANGES[2]

/** Start of the first bar: whole UTC hours or days, ending with the current one. */
export const rangeStart = (range: Range, now: number) => {
  const unit = range.step === HOUR ? HOUR : DAY
  return Math.floor(now / unit) * unit + unit - range.steps * range.step
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" })
export function countryName(code: string | undefined): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return "Unknown"
  return countryNames.of(code) ?? code
}

/** "Dhaka, Dhaka Division, Bangladesh", or as much of it as is known. */
export const placeName = (p: Pick<Visit, "city" | "region" | "country">) =>
  [p.city, p.region === p.city ? undefined : p.region, countryName(p.country)].filter(Boolean).join(", ")

export type Row = { name: string; visitors: number; views: number }

function rank(visits: Visit[], name: (v: Visit) => string | undefined): Row[] {
  const rows = new Map<string, { people: Set<string>; views: number }>()
  for (const visit of visits) {
    const n = name(visit)
    if (!n) continue
    const row = rows.get(n) ?? { people: new Set<string>(), views: 0 }
    row.people.add(visit.v)
    row.views++
    rows.set(n, row)
  }
  return [...rows]
    .map(([n, r]) => ({ name: n, visitors: r.people.size, views: r.views }))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views || a.name.localeCompare(b.name))
}

export type Visitor = { id: string; place: string; network?: string; device: string; from?: string; first: number; last: number; views: number; pages: string[] }

export function summarize(all: Visit[], range: Range, now: number) {
  const start = rangeStart(range, now)
  const visits = all.filter((v) => v.t >= start && v.t <= now)
  const people = new Map<string, Visitor>()
  const bars = Array.from({ length: range.steps }, (_, i) => ({ t: start + i * range.step, people: new Set<string>(), views: 0 }))
  for (const v of visits) {
    const bar = bars[Math.floor((v.t - start) / range.step)]
    if (bar) {
      bar.people.add(v.v)
      bar.views++
    }
    const seen = people.get(v.v)
    if (!seen) {
      people.set(v.v, { id: v.v, place: placeName(v), network: v.network, device: v.device, from: v.from, first: v.t, last: v.t, views: 1, pages: [v.path] })
      continue
    }
    seen.views++
    seen.last = Math.max(seen.last, v.t)
    seen.first = Math.min(seen.first, v.t)
    seen.from ??= v.from
    if (!seen.pages.includes(v.path)) seen.pages.push(v.path)
  }
  return {
    visitors: people.size,
    views: visits.length,
    activeNow: new Set(visits.filter((v) => v.t > now - 5 * 60_000).map((v) => v.v)).size,
    countries: rank(visits, (v) => (v.country ? countryName(v.country) : undefined)).length,
    bars: bars.map((b) => ({ t: b.t, visitors: b.people.size, views: b.views })),
    places: rank(visits, placeName),
    networks: rank(visits, (v) => v.network),
    pages: rank(visits, (v) => v.path),
    sources: rank(visits, (v) => v.from),
    latest: [...people.values()].sort((a, b) => b.last - a.last),
  }
}
