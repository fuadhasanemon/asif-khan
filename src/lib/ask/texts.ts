import "server-only"
import { chmodSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"

import { publicationById } from "@/lib/content"

import { askDir } from "./dir"
import { ASK_PATH, type LibraryEntry } from "./model"

/**
 * The full texts of the books and papers in Asif's library, cut into passages
 * of about 250 words and searched word by word (SQLite FTS5). They live in
 * ASK_DIR only: most are under copyright and this repository is public. A
 * visitor sees what the assistant writes about them, never the passages.
 */
export type Work = { id: number; authors: string; title: string; year: string; link: string; publication: string | null; label: string; pages: number }
/** Work, first page, last page, text. Pages are counted from the front of the PDF. */
export type Passage = [number, number, number, string]

/** Passages sent with one question, and the most of them from one work. */
export const MAX_PASSAGES = 14
const PER_WORK = 3
/** Passages looked at for each search, before the searches are put together. */
const DEPTH = 40

const SCHEMA = `
  CREATE TABLE works (id INTEGER PRIMARY KEY, authors TEXT NOT NULL, title TEXT NOT NULL, year TEXT NOT NULL, link TEXT NOT NULL, publication TEXT, label TEXT NOT NULL, pages INTEGER NOT NULL) STRICT;
  CREATE VIRTUAL TABLE passages USING fts5(head, body, work UNINDEXED, first UNINDEXED, last UNINDEXED, tokenize = 'porter unicode61 remove_diacritics 2');
  CREATE TABLE loading (batch TEXT NOT NULL, part INTEGER NOT NULL) STRICT;
`

const shared = globalThis as typeof globalThis & { askTexts?: { file: string; db: DatabaseSync } }
const fileIn = (dir: string, name: string) => join(/* turbopackIgnore: true */ dir, name)

/** Null until texts have been loaded. */
function textsDb(): DatabaseSync | null {
  const dir = askDir()
  if (!dir) return null
  const file = fileIn(dir, "texts.db")
  if (shared.askTexts?.file === file) return shared.askTexts.db
  closeTexts()
  if (!existsSync(file)) return null
  shared.askTexts = { file, db: new DatabaseSync(file, { readOnly: true }) }
  return shared.askTexts.db
}

export function closeTexts() {
  shared.askTexts?.db.close()
  shared.askTexts = undefined
}

export const hasTexts = () => textsDb() !== null

export function textsSummary(): { works: number; passages: number; pages: number } | null {
  const db = textsDb()
  if (!db) return null
  const { works, pages } = db.prepare("SELECT count(*) AS works, coalesce(sum(pages), 0) AS pages FROM works").get() as { works: number; pages: number }
  const { passages } = db.prepare("SELECT count(*) AS passages FROM passages").get() as { passages: number }
  return { works, passages, pages }
}

/** Name of every work by others, for the list of what the library holds. */
export function textLabels(): string[] {
  const rows = textsDb()?.prepare("SELECT label FROM works WHERE publication IS NULL").all() ?? []
  return (rows as { label: string }[]).map((r) => r.label)
}

/* ── Searching ─────────────────────────────────────────────────────────── */

/** Any of the words may match. Quoted, so nothing in them is read as a search command. */
const anyWord = (text: string) => [...new Set(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) ?? [])].slice(0, 40).map((w) => `"${w}"`).join(" OR ")

type Row = Work & { rowid: number; first: number; last: number; body: string }

/**
 * The passages that best match several searches together, grouped by work and
 * in page order. A passage high in any one search counts, and more so when
 * several find it.
 */
export function findPassages(searches: string[], url: (path: string) => string, limit = MAX_PASSAGES): LibraryEntry[] {
  const db = textsDb()
  if (!db) return []
  const search = db.prepare("SELECT rowid, work FROM passages WHERE passages MATCH ? ORDER BY bm25(passages, 2.0, 1.0) LIMIT ?")
  const scores = new Map<number, { work: number; score: number }>()
  for (const text of searches) {
    const words = anyWord(text)
    if (!words) continue
    ;(search.all(words, DEPTH) as { rowid: number; work: number }[]).forEach((r, rank) => {
      const seen = scores.get(r.rowid)
      scores.set(r.rowid, { work: r.work, score: (seen?.score ?? 0) + 1 / (10 + rank) })
    })
  }
  const taken = new Map<number, number[]>()
  let left = limit
  for (const [rowid, { work }] of [...scores].sort((a, b) => b[1].score - a[1].score)) {
    if (!left) break
    const own = taken.get(work) ?? []
    if (own.length >= PER_WORK) continue
    taken.set(work, [...own, rowid])
    left--
  }
  const read = db.prepare("SELECT p.rowid, p.first, p.last, p.body, w.* FROM passages p JOIN works w ON w.id = p.work WHERE p.rowid = ?")
  return [...taken.values()].flatMap((rows) =>
    rows
      .sort((a, b) => a - b)
      .map((rowid) => asEntry(read.get(rowid) as Row, url)),
  )
}

function asEntry(r: Row, url: (path: string) => string): LibraryEntry {
  const own = r.publication ? publicationById.get(r.publication) : undefined
  return {
    id: `text-${r.id}`,
    stamp: own ? "published" : "reading",
    title: r.label,
    work: own?.title ?? r.title,
    source: own ? url(own.href) : r.link || url(ASK_PATH),
    paragraphs: [r.body],
    authors: r.authors,
    year: r.year,
    pages: [r.first, r.last],
  }
}

/* ── Loading ───────────────────────────────────────────────────────────── */

const isText = (v: unknown): v is string => typeof v === "string"
const isWork = (v: unknown): v is Work => {
  const w = v as Partial<Work> | null
  return (
    !!w &&
    Number.isInteger(w.id) &&
    Number.isInteger(w.pages) &&
    [w.authors, w.title, w.year, w.link, w.label].every(isText) &&
    (w.link === "" || w.link!.startsWith("https://")) &&
    (w.publication === null || (isText(w.publication) && publicationById.has(w.publication)))
  )
}
const isPassage = (v: unknown): v is Passage => Array.isArray(v) && v.length === 4 && v.slice(0, 3).every(Number.isInteger) && isText(v[3])

/**
 * Takes one part of a new set of texts: one JSON object on each line, a work or
 * a passage. Parts arrive in order. The old texts stay in use until the last
 * part is in, and then the new set replaces them whole. Returns what is wrong,
 * or null.
 */
export function loadPart(batch: string, part: number, of: number, lines: string): string | null {
  const dir = askDir()
  if (!dir) return "Storage is not set up on this server (ASK_DIR)."
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = fileIn(dir, "texts.new.db")
  if (part === 1) for (const end of ["", "-journal"]) rmSync(file + end, { force: true })
  else if (!existsSync(file)) return "Start again from part 1."
  const db = new DatabaseSync(file)
  try {
    if (part === 1) {
      chmodSync(file, 0o600)
      db.exec(SCHEMA)
      db.prepare("INSERT INTO loading VALUES (?, 0)").run(batch)
    }
    const at = db.prepare("SELECT batch, part FROM loading").get() as { batch: string; part: number } | undefined
    if (at?.batch !== batch) return "Another set of texts is being loaded. Start again from part 1."
    // The answer to this part got lost on its way, and it was sent again.
    if (at.part === part) return null
    if (at.part !== part - 1) return `Part ${at.part + 1} comes next.`
    db.exec("BEGIN")
    const problem = addLines(db, lines)
    if (problem) {
      db.exec("ROLLBACK")
      return problem
    }
    db.prepare("UPDATE loading SET part = ?").run(part)
    db.exec("COMMIT")
    if (part < of) return null
    const { n } = db.prepare("SELECT count(*) AS n FROM passages").get() as { n: number }
    if (!n) return "There are no passages in these files."
    db.exec("INSERT INTO passages(passages) VALUES ('optimize')")
  } finally {
    db.close()
  }
  closeTexts()
  renameSync(file, fileIn(dir, "texts.db"))
  return null
}

function addLines(db: DatabaseSync, lines: string): string | null {
  const addWork = db.prepare("INSERT INTO works VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
  const addPassage = db.prepare("INSERT INTO passages (head, body, work, first, last) VALUES (?, ?, ?, ?, ?)")
  const headOf = db.prepare("SELECT authors || ' ' || title AS head FROM works WHERE id = ?")
  for (const [i, line] of lines.split("\n").entries()) {
    if (!line) continue
    let row: { work?: unknown; passage?: unknown }
    try {
      row = (JSON.parse(line) as typeof row | null) ?? {}
    } catch {
      return `Line ${i + 1} is not readable.`
    }
    if (isWork(row.work)) {
      const w = row.work
      addWork.run(w.id, w.authors, w.title, w.year, w.link, w.publication, w.label, w.pages)
    } else if (isPassage(row.passage)) {
      const [work, first, last, body] = row.passage
      const found = headOf.get(work) as { head: string } | undefined
      if (!found) return `Line ${i + 1} belongs to a work that is not listed.`
      addPassage.run(found.head, body, work, first, last)
    } else return `Line ${i + 1} is neither a work nor a passage.`
  }
  return null
}
