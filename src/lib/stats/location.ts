import "server-only"
import { join } from "node:path"

import { Mmdb } from "@/lib/stats/mmdb"

/** Approximate place and network of a visitor. Empty when unknown. */
export type Place = { country?: string; region?: string; city?: string; network?: string }

const RECHECK = 6 * 3600_000
/** deploy.sh keeps a copy in GEOIP_DIR; setup-analytics.sh keeps one in the second folder. */
const folders = () => [process.env.GEOIP_DIR, "/usr/local/share/geoip"].filter((d): d is string => !!d)

type Slot = { db: Mmdb | null; until: number }
const slots = new Map<string, Promise<Slot>>()

async function openFirst(name: string): Promise<Slot> {
  for (const dir of folders()) {
    try {
      return { db: await Mmdb.open(join(/* turbopackIgnore: true */ dir, name)), until: Date.now() + RECHECK }
    } catch {
      // Missing or damaged: try the next folder.
    }
  }
  return { db: null, until: Date.now() + 5 * 60_000 }
}

/** The open database, reopened now and then to pick up the monthly update. */
async function database(name: string): Promise<Mmdb | null> {
  let slot = slots.get(name)
  if (!slot || (await slot).until < Date.now()) {
    const old = slot
    // Another request may have reopened it while this one waited.
    if (slots.get(name) === old) {
      slots.set(name, openFirst(name))
      // Lookups that already hold the old file finish well within a minute.
      if (old) setTimeout(() => void old.then((s) => s.db?.close()).catch(() => {}), 60_000).unref()
    }
    slot = slots.get(name)!
  }
  return (await slot).db
}

export const locationReady = async () => (await database("city.mmdb")) !== null

type City = { country?: { iso_code?: string }; subdivisions?: { names?: { en?: string } }[]; city?: { names?: { en?: string } } }
type Asn = { autonomous_system_organization?: string }

export async function locate(ip: string): Promise<Place> {
  const find = async <T>(name: string) => {
    try {
      return ((await (await database(name))?.lookup(ip)) ?? undefined) as T | undefined
    } catch {
      return undefined
    }
  }
  const [city, asn] = await Promise.all([find<City>("city.mmdb"), find<Asn>("asn.mmdb")])
  const text = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 80) : undefined)
  return {
    country: text(city?.country?.iso_code),
    region: text(city?.subdivisions?.[0]?.names?.en),
    city: text(city?.city?.names?.en),
    network: text(asn?.autonomous_system_organization),
  }
}
