import "server-only"
import { randomBytes } from "node:crypto"
import { chmodSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"

import type { Answer } from "./answer"
import { answerText } from "./answer"
import type { RequestKind, Stamp } from "./model"
import { askDir } from "./store"

/**
 * Saved chats, visitors' requests, the public tally and the money spent, in one SQLite file in
 * ASK_DIR. No address of a visitor, scrambled or not, is ever written here.
 */
export const KEEP_CHATS_MS = 365 * 24 * 3600_000

const SCHEMA = `
  PRAGMA foreign_keys = ON;
  PRAGMA secure_delete = ON;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, started INTEGER NOT NULL, page TEXT, preview INTEGER NOT NULL DEFAULT 0) STRICT;
  CREATE TABLE IF NOT EXISTS turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    stamps TEXT NOT NULL,
    sources TEXT NOT NULL,
    answered INTEGER NOT NULL,
    sent INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE INDEX IF NOT EXISTS turns_chat ON turns(chat);
  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    times TEXT NOT NULL,
    details TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE IF NOT EXISTS tally (name TEXT PRIMARY KEY, n INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS spend (month TEXT PRIMARY KEY, usd REAL NOT NULL) STRICT;
`

/** Shared across the server's bundles, so one process opens the file once. */
const open = globalThis as typeof globalThis & { askDb?: { dir: string; db: DatabaseSync } }

export function askDb(): DatabaseSync {
  const dir = askDir()
  if (!dir) throw new Error("ASK_DIR is not set.")
  if (open.askDb?.dir === dir) return open.askDb.db
  open.askDb?.db.close()
  open.askDb = undefined
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = join(/* turbopackIgnore: true */ dir, "ask.db")
  const db = new DatabaseSync(file)
  db.exec(SCHEMA)
  chmodSync(file, 0o600)
  open.askDb = { dir, db }
  return db
}

export type PastTurn = { question: string; answer: string }
export type Tally = { asked: number; answered: number; none: number }

export const newChatId = () => randomBytes(18).toString("base64url")
export const chatExists = (id: string) => !!askDb().prepare("SELECT 1 FROM chats WHERE id = ?").get(id)

/** The latest answered turns of a chat, oldest first. */
export function pastTurns(chat: string, limit: number): PastTurn[] {
  const rows = askDb().prepare("SELECT question, answer FROM turns WHERE chat = ? AND answered = 1 ORDER BY id DESC LIMIT ?").all(chat, limit)
  return (rows as PastTurn[]).map((r) => ({ question: r.question, answer: r.answer })).reverse()
}

type NewTurn = { chat: string; page: string | null; preview: boolean; question: string; answer: Answer; answered: boolean }

/** Saves a turn (and its chat, if new) and returns the turn's number. The question must already be redacted. */
export function saveTurn(t: NewTurn, now = Date.now()): number {
  const db = askDb()
  db.exec("BEGIN IMMEDIATE")
  try {
    db.prepare("INSERT INTO chats (id, started, page, preview) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").run(t.chat, now, t.page, t.preview ? 1 : 0)
    const { lastInsertRowid } = db
      .prepare("INSERT INTO turns (chat, at, question, answer, stamps, sources, answered) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(t.chat, now, t.question, answerText(t.answer), JSON.stringify(t.answer.stamps), JSON.stringify(t.answer.sources), t.answered ? 1 : 0)
    // Counts outlive deleted chats. Asif's own previews are not visitors' questions.
    if (t.answered && !t.preview) {
      count("asked")
      if (t.answer.sources.length) count("answered")
      if (t.answer.stamps.includes("none")) count("none")
    }
    db.exec("COMMIT")
    return Number(lastInsertRowid)
  } catch (e) {
    db.exec("ROLLBACK")
    throw e
  }
}

const count = (name: keyof Tally) => askDb().prepare("INSERT INTO tally VALUES (?, 1) ON CONFLICT (name) DO UPDATE SET n = n + 1").run(name)

export function readTally(): Tally {
  const rows = askDb().prepare("SELECT name, n FROM tally").all() as { name: string; n: number }[]
  const n = (name: string) => rows.find((r) => r.name === name)?.n ?? 0
  return { asked: n("asked"), answered: n("answered"), none: n("none") }
}

/** Puts a "Not on record" question on Asif's list. The chat id proves it is the visitor's own. */
export const sendToAsif = (chat: string, turn: number) =>
  Number(askDb().prepare(`UPDATE turns SET sent = 1 WHERE id = ? AND chat = ? AND stamps LIKE '%"none"%'`).run(turn, chat).changes) > 0

export const deleteChat = (id: string) => Number(askDb().prepare("DELETE FROM chats WHERE id = ?").run(id).changes) > 0
export const deleteOldChats = (now = Date.now()) => Number(askDb().prepare("DELETE FROM chats WHERE started < ?").run(now - KEEP_CHATS_MS).changes)

export type SavedTurn = { id: number; at: number; question: string; answer: string; stamps: Stamp[]; sources: string[]; answered: boolean; sent: boolean }
export type SavedChat = { id: string; started: number; page: string | null; preview: boolean; turns: SavedTurn[] }
export type ChatFilter = { text?: string; stamp?: Stamp; sent?: boolean }

/** Chats with a matching turn, newest first, each with all of its turns. */
export function findChats(f: ChatFilter, limit: number): SavedChat[] {
  const where: string[] = []
  const args: (string | number)[] = []
  if (f.text) {
    where.push("(instr(lower(question), lower(?)) > 0 OR instr(lower(answer), lower(?)) > 0)")
    args.push(f.text, f.text)
  }
  if (f.stamp) {
    where.push("instr(stamps, ?) > 0")
    args.push(JSON.stringify(f.stamp))
  }
  if (f.sent) where.push("sent = 1")
  const db = askDb()
  const chats = db
    .prepare(`SELECT * FROM chats WHERE id IN (SELECT chat FROM turns ${where.length ? `WHERE ${where.join(" AND ")}` : ""}) ORDER BY started DESC LIMIT ?`)
    .all(...args, limit) as { id: string; started: number; page: string | null; preview: number }[]
  const turns = db.prepare("SELECT * FROM turns WHERE chat = ? ORDER BY id")
  return chats.map((c) => ({
    id: c.id,
    started: c.started,
    page: c.page,
    preview: c.preview === 1,
    turns: (turns.all(c.id) as Record<string, string | number>[]).map((t) => ({
      id: Number(t.id),
      at: Number(t.at),
      question: String(t.question),
      answer: String(t.answer),
      stamps: JSON.parse(String(t.stamps)) as Stamp[],
      sources: (JSON.parse(String(t.sources)) as { title: string }[]).map((s) => s.title),
      answered: t.answered === 1,
      sent: t.sent === 1,
    })),
  }))
}

/* ── Requests for Asif ─────────────────────────────────────────────────── */

/** Names and emails live here only: never in a chat, and never sent to the model. */
export type NewRequest = { kind: RequestKind; name: string; email: string; subject: string; times: string; details: string }
export type SavedRequest = NewRequest & { id: number; at: number; done: boolean }
export const KEEP_REQUESTS_MS = 183 * 24 * 3600_000

export const saveRequest = (r: NewRequest, now = Date.now()) =>
  Number(
    askDb()
      .prepare("INSERT INTO requests (at, kind, name, email, subject, times, details) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(now, r.kind, r.name, r.email, r.subject, r.times, r.details).lastInsertRowid,
  )
/** Open ones first, newest first within each group. */
export const readRequests = (limit = 200): SavedRequest[] =>
  (askDb().prepare("SELECT * FROM requests ORDER BY done, at DESC, id DESC LIMIT ?").all(limit) as (Omit<SavedRequest, "done"> & { done: number })[]).map((r) => ({ ...r, done: r.done === 1 }))
export const openRequests = () => Number(askDb().prepare("SELECT count(*) AS n FROM requests WHERE done = 0").get()!.n)
export const markRequest = (id: number, done: boolean) => void askDb().prepare("UPDATE requests SET done = ? WHERE id = ?").run(done ? 1 : 0, id)
export const deleteRequest = (id: number) => void askDb().prepare("DELETE FROM requests WHERE id = ?").run(id)
export const deleteOldRequests = (now = Date.now()) => Number(askDb().prepare("DELETE FROM requests WHERE at < ?").run(now - KEEP_REQUESTS_MS).changes)

const monthOf = (now: number) => new Date(now).toISOString().slice(0, 7)
export const spentThisMonth = (now = Date.now()) => Number(askDb().prepare("SELECT usd FROM spend WHERE month = ?").get(monthOf(now))?.usd ?? 0)
export const addSpend = (usd: number, now = Date.now()) =>
  askDb().prepare("INSERT INTO spend VALUES (?, ?) ON CONFLICT (month) DO UPDATE SET usd = usd + excluded.usd").run(monthOf(now), usd)
