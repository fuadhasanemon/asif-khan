import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { hasApiKey } from "./engine"
import { DEFAULT_GREETING, DEFAULT_NAME, isAnswerModel, type AnswerModel } from "./model"
import { askDir } from "./store"

export type Visibility = "me" | "everyone"
export type Settings = { visibility: Visibility; name: string; greeting: string; /** Null: the server's own setting decides. */ model: AnswerModel | null }
const fileIn = (dir: string, name: string) => join(/* turbopackIgnore: true */ dir, name)

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")

/** Anything missing or unreadable falls back to hidden, with the standard name and greeting. */
export async function readSettings(): Promise<Settings> {
  const dir = askDir()
  let saved: Partial<Record<keyof Settings, unknown>> = {}
  try {
    if (dir) saved = (JSON.parse(await readFile(fileIn(dir, "settings.json"), "utf8")) as typeof saved | null) ?? {}
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.error("Assistant settings not readable, so it stays hidden:", (e as Error).message)
  }
  return {
    visibility: saved.visibility === "everyone" ? "everyone" : "me",
    name: text(saved.name, MAX_NAME) || DEFAULT_NAME,
    greeting: text(saved.greeting, MAX_GREETING) || DEFAULT_GREETING,
    model: isAnswerModel(saved.model) ? saved.model : null,
  }
}
export const MAX_NAME = 40
export const MAX_GREETING = 400

/** One change at a time, so two saves can't undo each other. */
let queue: Promise<unknown> = Promise.resolve()
export function saveSettings(change: Partial<Settings>): Promise<void> {
  const next = queue.then(async () => {
    const dir = askDir()
    if (!dir) throw new Error("ASK_DIR is not set.")
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const tmp = fileIn(dir, `${randomUUID()}.tmp`)
    await writeFile(tmp, JSON.stringify({ ...(await readSettings()), ...change }), { mode: 0o600 })
    await rename(tmp, fileIn(dir, "settings.json"))
  })
  queue = next.catch(() => {})
  return next
}

/** Public only when it is switched to "Everyone" and could answer at all. */
export const askIsPublic = async () => hasApiKey() && (await readSettings()).visibility === "everyone"
