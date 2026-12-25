import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { absoluteUrl, content, publications } from "@/lib/content"
import { isManuscript } from "@/lib/publication"

import { askDir } from "./dir"
import { approvedEntries, contentEntries } from "./entries"
import {
  MAX_BATCH,
  MAX_ENTRY_CHARS,
  MAX_LIBRARY_TOKENS,
  MAX_MANUSCRIPT_CHARS,
  MAX_READING_CHARS,
  WRITTEN_KINDS,
  type LibraryEntry,
  type WrittenDetails,
  type WrittenEntry,
} from "./model"
import { alwaysTokens } from "./pick"
import { textLabels } from "./texts"

export { askDir }

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/
const libraryDir = (dir: string) => join(/* turbopackIgnore: true */ dir, "library")
const fileOf = (dir: string, id: string) => join(/* turbopackIgnore: true */ libraryDir(dir), `${id}.json`)

/** Every hand-written entry, newest change first. A damaged file is skipped, so it can never load by accident. */
export async function readWritten(): Promise<WrittenEntry[]> {
  const dir = askDir()
  if (!dir) return []
  const files = await readdir(libraryDir(dir)).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [] as string[]
    throw e
  })
  const entries: WrittenEntry[] = []
  for (const file of files) {
    const id = file.replace(/\.json$/, "")
    if (id === file || !ID.test(id)) continue
    try {
      const raw = JSON.parse(await readFile(fileOf(dir, id), "utf8")) as WrittenEntry
      entries.push({ ...cleanEntry(raw), id, state: raw.state === "approved" ? "approved" : "draft", updated: String(raw.updated), approved: raw.approved ?? null })
    } catch (e) {
      console.error(`Library entry ${file} is not readable:`, (e as Error).message)
    }
  }
  return entries.sort((a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id))
}

/** Everything the assistant may read: the site's own content and the approved entries. */
export const assembleLibrary = (written: WrittenEntry[]): LibraryEntry[] => [
  ...contentEntries({ ...content, publications }, absoluteUrl),
  ...approvedEntries(written, publications, absoluteUrl),
]
export const readLibrary = async () => assembleLibrary(await readWritten())

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "")
const line = (v: unknown, max: number) => text(v, max).replace(/\s+/g, " ")

export function cleanEntry(d: Partial<Record<keyof WrittenDetails, unknown>>): WrittenDetails {
  return {
    kind: typeof d.kind === "string" && Object.hasOwn(WRITTEN_KINDS, d.kind) ? (d.kind as WrittenDetails["kind"]) : "note",
    title: line(d.title, 200),
    text: text(d.text, MAX_ENTRY_CHARS),
    publication: typeof d.publication === "string" && d.publication ? d.publication : null,
    links: (Array.isArray(d.links) ? d.links : []).map((l) => line(l, 500)).filter(Boolean).slice(0, 20),
    starter: line(d.starter, 200),
  }
}

const isHttps = (s: string) => {
  try {
    return new URL(s).protocol === "https:"
  } catch {
    return false
  }
}

const NAMES_A_VENUE = /\b(journals?|submitted|submission|resubmi\w+|reviewers?|editors?|rejected|accepted|publisher)\b/i

/** Asif's rules for what an entry may hold. Returns what is wrong, or null. */
export function entryProblem(d: WrittenDetails): string | null {
  if (!d.title) return "Give the entry a title."
  if (!d.text) return "Write the entry's text."
  if (d.kind === "reading" && d.text.length > MAX_READING_CHARS) return `Keep a note on a book or article under ${MAX_READING_CHARS.toLocaleString("en-US")} characters, in your own words.`
  const p = publications.find((x) => x.id === d.publication)
  if (d.publication && !p) return "That publication is not on the site."
  if (d.kind === "manuscript") {
    if (!p || !isManuscript(p)) return "Choose the unpublished paper this entry describes."
    if (d.text.length > MAX_MANUSCRIPT_CHARS) return `Keep it under ${MAX_MANUSCRIPT_CHARS} characters: the question, the data and the method.`
    if (NAMES_A_VENUE.test(`${d.title}\n${d.text}`)) return "Leave out where the paper was sent, and what became of it."
  } else if (p && isManuscript(p)) return "For an unpublished paper, choose the kind “What an unpublished paper asks, and how”."
  if (d.kind === "article" && (!p || p.type === "dataset")) return "Choose the published paper this entry explains."
  if (d.kind === "dataset" && p?.type !== "dataset") return "Choose the dataset this entry explains."
  const bad = d.links.find((l) => !isHttps(l))
  if (bad) return `This link is not a full https address: ${bad}`
  const all = `${d.title}\n${d.text}\n${d.starter}`.toLowerCase()
  if (/[\w.+-]+@[\w-]+\.\w/.test(all.replaceAll(content.site.contact.email.toLowerCase(), ""))) return "Remove the email address. Only your public one may be given out."
  const city = content.site.contact.location.split(",")[0]!.trim().toLowerCase()
  if (city && all.includes(city)) return "Remove the home city. The assistant must not know it."
  const paper = publications.find((x) => x.id !== p?.id && isManuscript(x) && all.includes(x.title.toLowerCase()))
  if (paper) return `Remove the unpublished paper “${paper.title}”. Its status already comes from the site.`
  return null
}

/** One change at a time, so the size check and the save can't be split by another save. */
let queue: Promise<unknown> = Promise.resolve()
function change<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const next = queue.then(async () => {
    const dir = askDir()
    if (!dir) throw new Error("ASK_DIR is not set.")
    await mkdir(libraryDir(dir), { recursive: true, mode: 0o700 })
    return work(dir)
  })
  queue = next.catch(() => {})
  return next
}

async function write(dir: string, entry: WrittenEntry) {
  const tmp = join(/* turbopackIgnore: true */ libraryDir(dir), `${randomUUID()}.tmp`)
  await writeFile(tmp, JSON.stringify(entry, null, 2), { mode: 0o600 })
  await rename(tmp, fileOf(dir, entry.id))
}

/**
 * Saves an entry as a draft or as approved. A draft is not read by the
 * assistant, so saving an approved entry as a draft takes it out.
 */
export const saveEntry = (id: string | null, details: WrittenDetails, approve: boolean, now = new Date()) =>
  change(async (dir): Promise<string | null> => {
    const d = cleanEntry(details)
    const problem = entryProblem(d)
    if (problem) return problem
    if (id !== null && !ID.test(id)) return "That entry does not exist."
    const all = await readWritten()
    if (id !== null && !all.some((e) => e.id === id)) return "That entry was removed. Copy your text and add it as a new entry."
    const stamp = now.toISOString()
    const entry: WrittenEntry = { ...d, id: id ?? randomUUID(), state: approve ? "approved" : "draft", updated: stamp, approved: approve ? stamp : null }
    if (approve) {
      const full = sizeProblem([...all.filter((e) => e.id !== entry.id), entry])
      if (full) return full
    }
    await write(dir, entry)
    return null
  })

function sizeProblem(written: WrittenEntry[]): string | null {
  const size = alwaysTokens(assembleLibrary(written), textLabels())
  if (size <= MAX_LIBRARY_TOKENS) return null
  return `With this entry the library would be about ${size.toLocaleString("en-US")} tokens, over the limit of ${MAX_LIBRARY_TOKENS.toLocaleString("en-US")}. Shorten it, or take another entry out first.`
}

/** Approves drafts as they are saved. `seen` holds each id with the `updated` time it had on the page, so a draft changed since is left alone. */
export const approveDrafts = (seen: { id: string; updated: string }[], now = new Date()) =>
  change(async (dir): Promise<{ approved: number; problems: string[] }> => {
    const result = { approved: 0, problems: [] as string[] }
    let all = await readWritten()
    const stamp = now.toISOString()
    for (const { id, updated } of seen.slice(0, MAX_BATCH)) {
      const draft = all.find((e) => e.id === id)
      if (!draft || draft.state === "approved") continue
      const entry: WrittenEntry = { ...draft, state: "approved", updated: stamp, approved: stamp }
      const next = all.map((e) => (e.id === id ? entry : e))
      const problem = draft.updated !== updated ? "This draft changed after you opened the page. Reload and read it again." : (entryProblem(draft) ?? sizeProblem(next))
      if (problem) {
        result.problems.push(`${draft.title}: ${problem}`)
        continue
      }
      await write(dir, entry)
      all = next
      result.approved++
    }
    return result
  })

export const removeEntry = (id: string) =>
  change(async (dir) => {
    if (ID.test(id)) await rm(fileOf(dir, id), { force: true })
  })

/** Adds entries from a file, always as drafts. An entry whose id is already here is left alone. */
export const importDrafts = (value: unknown, now = new Date()) =>
  change(async (dir): Promise<{ added: number; skipped: number; problems: string[] }> => {
    const have = new Set((await readWritten()).map((e) => e.id))
    const result = { added: 0, skipped: 0, problems: [] as string[] }
    if (!Array.isArray(value)) return { ...result, problems: ["This file is not a list of entries."] }
    for (const raw of value.slice(0, MAX_BATCH) as (Partial<WrittenEntry> | null)[]) {
      const d = cleanEntry(raw ?? {})
      const id = typeof raw?.id === "string" && ID.test(raw.id) ? raw.id : randomUUID()
      const problem = entryProblem(d)
      if (problem) result.problems.push(`${d.title || "Untitled"}: ${problem}`)
      else if (have.has(id)) result.skipped++
      else {
        await write(dir, { ...d, id, state: "draft", updated: now.toISOString(), approved: null })
        have.add(id)
        result.added++
      }
    }
    return result
  })
