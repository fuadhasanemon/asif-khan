import "server-only"
import { chmod, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { askDb, deleteOldChats, deleteOldRequests } from "./db"
import { askDir, readWritten } from "./store"

/** A chat a visitor deletes leaves the last backup within this many days. */
export const KEEP_BACKUPS = 7
const HOUR = 3600_000
const NAME = /^ask-(\d{4}-\d{2}-\d{2})\.(db|library\.json)$/

/** Deletes chats older than 12 months and requests older than six, makes the day's backup, and drops old backups. Safe to run at any time. */
export async function upkeep(now = Date.now()) {
  const dir = askDir()
  if (!dir) return
  // Nothing to look after until the assistant has been used.
  const used = await stat(join(/* turbopackIgnore: true */ dir, "ask.db")).then(() => true, () => false)
  if (used) {
    deleteOldChats(now)
    deleteOldRequests(now)
  }

  const backups = join(/* turbopackIgnore: true */ dir, "backups")
  await mkdir(backups, { recursive: true, mode: 0o700 })
  const day = (t: number) => new Date(t).toISOString().slice(0, 10)
  const at = (name: string) => join(/* turbopackIgnore: true */ backups, name)
  const oldest = day(now - (KEEP_BACKUPS - 1) * 24 * HOUR)
  const have = await readdir(backups)
  for (const name of have) {
    const date = NAME.exec(name)?.[1]
    if (date && date < oldest) await rm(at(name), { force: true })
  }
  const db = `ask-${day(now)}.db`
  if (used && !have.includes(db)) {
    askDb().prepare("VACUUM INTO ?").run(at(db))
    await chmod(at(db), 0o600)
  }
  const library = `ask-${day(now)}.library.json`
  if (!have.includes(library)) {
    const entries = await readWritten()
    if (entries.length) await writeFile(at(library), JSON.stringify(entries, null, 2), { mode: 0o600 })
  }
}

export function startUpkeep() {
  const run = () => upkeep().catch((e: Error) => console.error("Assistant upkeep failed:", e.message))
  setTimeout(run, 60_000).unref()
  setInterval(run, HOUR).unref()
}
