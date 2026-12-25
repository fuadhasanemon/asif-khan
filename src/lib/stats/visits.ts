import "server-only"
import { createHmac, randomBytes } from "node:crypto"
import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import { isIP } from "node:net"
import { isAbsolute, join } from "node:path"

import { locate } from "@/lib/stats/location"
import { DAY, type Visit } from "@/lib/stats/summary"

/**
 * Page views, one JSON line each, in one file per UTC day. The folder is outside
 * the releases, so the record survives deploys. A visitor is a keyed hash of
 * address and browser: neither is stored, and the hash can't be turned back
 * without the key file.
 */
export const KEEP_DAYS = 400
const MAX_DAY_BYTES = 10 * 1024 * 1024
const MAX_PER_MINUTE = 60

export function visitsDir(): string | null {
  const dir = process.env.VISITS_DIR
  return dir && isAbsolute(dir) ? dir : null
}

const fileFor = (dir: string, t: number) => join(/* turbopackIgnore: true */ dir, `${new Date(t).toISOString().slice(0, 10)}.jsonl`)

let key: Promise<Buffer> | undefined
function visitorKey(dir: string): Promise<Buffer> {
  const path = join(/* turbopackIgnore: true */ dir, "key")
  key ??= (async () => {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    // "wx" never replaces a key: a new one would count everybody again.
    await writeFile(path, randomBytes(32), { mode: 0o600, flag: "wx" }).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "EEXIST") throw e
    })
    return readFile(path)
  })()
  key.catch(() => (key = undefined))
  return key
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python|scan/i
export const isBot = (agent: string) => !agent || BOT.test(agent)

let minute = 0
const recent = new Map<string, number>()
function tooMany(ip: string, now: number): boolean {
  const m = Math.floor(now / 60_000)
  if (m !== minute) {
    minute = m
    recent.clear()
  }
  const n = (recent.get(ip) ?? 0) + 1
  recent.set(ip, n)
  return n > MAX_PER_MINUTE
}

/** Records one page view. Returns false when it is not counted. */
export async function recordVisit(view: { ip: string; agent: string; path: string; from?: string }, now = Date.now()): Promise<boolean> {
  const dir = visitsDir()
  if (!dir || !isIP(view.ip) || isBot(view.agent) || tooMany(view.ip, now)) return false
  const visitor = createHmac("sha256", await visitorKey(dir)).update(`${view.ip}\n${view.agent}`).digest("base64url").slice(0, 16)
  const file = fileFor(dir, now)
  const size = await stat(file).then((s) => s.size, () => null)
  if (size !== null && size > MAX_DAY_BYTES) return false
  const visit: Visit = {
    t: now,
    v: visitor,
    path: view.path,
    from: view.from,
    device: /ipad|tablet/i.test(view.agent) ? "Tablet" : /mobi|android|iphone/i.test(view.agent) ? "Phone" : "Computer",
    ...(await locate(view.ip)),
  }
  await appendFile(file, JSON.stringify(visit) + "\n", { mode: 0o600 })
  if (size === null) await removeOld(dir, now)
  return true
}

const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/

async function removeOld(dir: string, now: number) {
  for (const name of await readdir(dir)) {
    const day = DAY_FILE.exec(name)?.[1]
    if (day && Date.parse(day) < now - KEEP_DAYS * DAY) await rm(join(/* turbopackIgnore: true */ dir, name), { force: true })
  }
}

/** Every recorded view since `since`. */
export async function readVisits(since: number): Promise<Visit[]> {
  const dir = visitsDir()
  if (!dir) return []
  const names = await readdir(dir).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [] as string[]
    throw e
  })
  const visits: Visit[] = []
  for (const name of names.sort()) {
    const day = DAY_FILE.exec(name)?.[1]
    if (!day || Date.parse(day) + DAY <= since) continue
    for (const line of (await readFile(join(/* turbopackIgnore: true */ dir, name), "utf8")).split("\n")) {
      if (!line) continue
      try {
        const visit = JSON.parse(line) as Visit
        if (visit.t >= since) visits.push(visit)
      } catch {
        // A line cut short by a crash: skip it, keep the rest.
      }
    }
  }
  return visits
}
