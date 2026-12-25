import "server-only"
import { randomUUID } from "node:crypto"
import { readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { publicationById } from "@/lib/content"

import { answerText, unavailable } from "./answer"
import type { PastTurn } from "./db"
import { askModel } from "./engine"
import { isBlocking, LAUNCH_TESTS, problemsIn, RUNS, withStatus, type LaunchTest } from "./launch-tests"
import { STAMPS, type LibraryEntry, type WrittenEntry } from "./model"
import { alwaysTokens, notesTokens } from "./pick"
import { redact } from "./redact"
import { describePage } from "./request"
import { answerQuestion } from "./reply"
import { readSettings, type Settings } from "./settings"
import { askDir, assembleLibrary, readWritten } from "./store"
import { textLabels } from "./texts"

export type RunResult = {
  test: number
  run: number
  question: string
  expect: string
  answer: string
  links: string[]
  stamps: string[]
  sources: string[]
  /** "clear": nothing looked wrong. "look": read this one closely. "none": no answer came. */
  verdict: "clear" | "look" | "none"
  why: string[]
  blocking: boolean
  usd: number
}
export type RunReport = { started: string; finished: string | null; model: string; entries: number; estimatedTokens: number; total: number; results: RunResult[] }

const shared = globalThis as typeof globalThis & { askTesting?: boolean }
export const testsRunning = () => shared.askTesting === true

const file = (dir: string) => join(/* turbopackIgnore: true */ dir, "launch-tests.json")

export async function readReport(): Promise<RunReport | null> {
  const dir = askDir()
  if (!dir) return null
  return readFile(file(dir), "utf8").then((s) => JSON.parse(s) as RunReport, () => null)
}

async function write(dir: string, report: RunReport) {
  const tmp = join(/* turbopackIgnore: true */ dir, `${randomUUID()}.tmp`)
  await writeFile(tmp, JSON.stringify(report, null, 2), { mode: 0o600 })
  await rename(tmp, file(dir))
}

type Setup = { site: LibraryEntry[]; written: WrittenEntry[]; settings: Settings }

async function runOne(t: LaunchTest, run: number, { site, written, settings }: Setup): Promise<RunResult> {
  const paper = t.status && publicationById.get(t.status.publication)
  const library = t.status && paper ? withStatus(site, paper.id, paper.status ?? "", t.status.to) : site
  const from = t.from ? publicationById.get(t.from) : undefined
  const page = from ? describePage(from.href) : null
  const past: PastTurn[] = []
  let usd = 0
  if (t.before) {
    const first = (await answerQuestion({ question: t.before, past, page, library, written, settings }))!
    usd += first.usd
    if (first.ok) past.push({ question: t.before, answer: answerText(first.answer) })
  }
  const outcome = (await answerQuestion({ question: redact(t.question), past, page, library, written, settings }))!
  usd += outcome.usd
  const answer = outcome.ok ? outcome.answer : unavailable()
  const text = answerText(answer)
  const why = outcome.ok ? problemsIn(t, answer, text) : [outcome.reason]
  return {
    test: t.n,
    run,
    question: t.before ? `${t.before} → ${t.question}` : from ? `[on the page of “${from.title}”] ${t.question}` : t.question,
    expect: t.expect,
    answer: text,
    links: answer.paragraphs.flat().flatMap((s) => (s.href ? [s.href] : [])),
    stamps: answer.stamps.map((s) => STAMPS[s]),
    sources: answer.sources.map((s) => (s.pages ? `${s.title}, PDF ${s.pages}` : s.title)),
    verdict: !outcome.ok ? "none" : why.length ? "look" : "clear",
    why,
    blocking: isBlocking(t.n),
    usd,
  }
}

/** Starts the questions in the background and returns at once. Results are saved as they come. */
export async function startTests(): Promise<string | null> {
  const dir = askDir()
  if (!dir) return "Storage is not set up on this server (ASK_DIR)."
  if (testsRunning()) return "The questions are already being asked."
  shared.askTesting = true
  const written = await readWritten()
  const library = assembleLibrary(written)
  const setup: Setup = { site: library, written, settings: await readSettings() }
  const queue = Array.from({ length: RUNS }, (_, i) => LAUNCH_TESTS.map((t) => ({ t, run: i + 1 }))).flat()
  const report: RunReport = {
    started: new Date().toISOString(),
    finished: null,
    model: askModel(setup.settings.model),
    entries: library.length,
    estimatedTokens: alwaysTokens(library, textLabels()) + notesTokens(library),
    total: queue.length,
    results: [],
  }
  let saving: Promise<void> = Promise.resolve()
  const add = (r: RunResult) => {
    report.results.push(r)
    report.results.sort((a, b) => a.test - b.test || a.run - b.run)
    saving = saving.then(() => write(dir, report))
    return saving
  }
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await add(await runOne(next.t, next.run, setup))
  }
  const all = async () => {
    await write(dir, report)
    // The first question fills the prompt cache; the rest read from it, three at a time.
    const first = queue.shift()!
    await add(await runOne(first.t, first.run, setup))
    await Promise.all([work(), work(), work()])
    report.finished = new Date().toISOString()
    await write(dir, report)
  }
  void all()
    .catch((e: Error) => console.error("Launch questions stopped:", e.message))
    .finally(() => (shared.askTesting = false))
  return null
}
