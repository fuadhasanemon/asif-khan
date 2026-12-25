/**
 * Checks a finished reply before anyone sees it. The stamp comes from the
 * entries the reply cites; the model has no say in it. Everything here returns
 * plain text and known links, never HTML.
 */
import site from "@content/site.json"

import { pageRange, READING_LIST_ID, type LibraryEntry, type Offer, type Stamp } from "./model"
import { FIXED, GENERAL_MARK, NOT_ON_RECORD_PLAIN, OFFERS, type Fixed } from "./prompt"

/** Part of an answer: plain text, perhaps a link. `refs` marks the end of a claim with the numbers of its sources, from 1. */
export type Segment = { t: string; href?: string; refs?: number[] }
/** `pages` names the pages of a full text that were cited, such as "pages 4–5, 12". */
export type SourceCard = { title: string; authors: string; year: string; link: string; stamp: Stamp; pages?: string }
export type Answer = { paragraphs: Segment[][]; stamps: Stamp[]; sources: SourceCard[]; offers?: Offer[] }

/** The parts of an API text block this code reads. */
export type ReplyBlock = { text: string; citations?: { type: string; search_result_index?: number }[] | null }

export const MAX_UNCITED_WORDS = 60
/** An answer from general knowledge cites nothing by nature, so it is kept short and labelled. */
export const MAX_GENERAL_WORDS = 130
/** This many words in a row, the same as in a source, are asked for again in other words. */
export const CLOSE_WORDS = 13
/** This many from a book are copying, and are never shown. */
export const COPIED_WORDS = 25

const URLS = /\[([^\]\n]*)\]\(([^)\s]+)\)|(?:https?:\/\/|www\.)[^\s<>"'“”‘’)\]]+/gi
const canonical = (url: string, base: string): string | null => {
  try {
    const u = new URL(/^www\./i.test(url) ? `https://${url}` : url, base)
    return u.protocol === "https:" ? u.href.replace(/\/$/, "") : null
  } catch {
    return null
  }
}

/** Every address that appears in the library. */
export function libraryLinks(library: LibraryEntry[], base: string): Set<string> {
  const links = new Set<string>()
  for (const e of library) {
    // Addresses printed inside a book are not the site's to recommend.
    for (const url of [e.source, ...((e.pages ? "" : e.paragraphs.join("\n")).match(/https:\/\/[^\s<>"'“”‘’)\]]+/g) ?? [])]) {
      const c = canonical(url.replace(/[.,;:!?।]+$/, ""), base)
      if (c) links.add(c)
    }
  }
  return links
}

/** Text with only library links left as links. Any other address is taken out. */
function linkify(text: string, allowed: Set<string>, base: string): Segment[] {
  const out: Segment[] = []
  const push = (t: string, href?: string) => {
    if (t) out.push(href ? { t, href } : { t })
  }
  let from = 0
  for (const m of text.matchAll(URLS)) {
    push(text.slice(from, m.index))
    const tail = m[2] ? "" : (/[.,;:!?।]+$/.exec(m[0])?.[0] ?? "")
    const url = canonical(m[2] ?? m[0].slice(0, m[0].length - tail.length), base)
    const ok = url !== null && allowed.has(url)
    // A label that is itself an address must not name one place and open another.
    const label = m[2] ? (/(https?:|www\.)/i.test(m[1]!) ? "" : m[1]!) : ""
    if (ok) push(label || url.replace(/^https:\/\//, ""), url)
    else push(label || "[link removed]")
    push(tail)
    from = m.index + m[0].length
  }
  push(text.slice(from))
  return out
}

const EMAIL = site.contact.email
/** Asif's own public address is the only one an answer may turn into a link. */
const withEmail = (segments: Segment[]): Segment[] =>
  segments.flatMap((s) => (s.href || !s.t.includes(EMAIL) ? [s] : s.t.split(EMAIL).flatMap((t, i): Segment[] => [...(i ? [{ t: EMAIL, href: `mailto:${EMAIL}` }] : []), ...(t ? [{ t }] : [])])))

const plainMarkdown = (s: string) => s.replace(/\*\*|__|`/g, "").replace(/(?<=[\p{L}\p{N}.,!?”"’)])\*(?!\*)|(?<![*\p{L}\p{N}])\*(?=[\p{L}\p{N}“"‘(])/gu, "")
const lineStart = (s: string) => s.replace(/^\s*#{1,6}\s+/, "").replace(/^\s*[-*]\s+/, "• ")

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean)
const keywords = (s: string) => new Set(s.toLowerCase().replace(/[’]/g, "'").match(/[a-z']{4,}|\d+/g) ?? [])

/** The fixed reply a text follows, or null. Replies may be adapted lightly, so most of the wording is enough. */
export function fixedReply(text: string): Fixed | null {
  const said = keywords(text)
  let best: Fixed | null = null
  let top = 0.65
  for (const [name, reply] of Object.entries(FIXED) as [Fixed, string][]) {
    const want = [...keywords(name === "NOT_ON_RECORD" ? NOT_ON_RECORD_PLAIN.split(". ")[0]! : reply)]
    const share = want.filter((w) => said.has(w)).length / want.length
    if (share > top) {
      top = share
      best = name
    }
  }
  return best
}

const SAYS_NOTHING_ON_RECORD =
  /\bnot on (the |his |asif's )?record\b|\bnothing on (the |his )?record\b|\brecord (holds|contains|has|lists) no\b|\bno record of\b|\bknow of no\b|\bcan(?:no|'|’)t find\b|\brecord (?:does not|doesn['’]t) (?:say|show|hold|contain|include|list|mention)\b|\bhas not published (?:a|any) (?:position|view)\b/i

const ORDER: Stamp[] = ["published", "dataset", "note", "status", "profile", "reading", "general", "none"]

const asParagraph = (t: string): Segment[][] => [[{ t }]]
/** A reply written in advance, which needs no model. */
export const readyAnswer = (text: string, library: LibraryEntry[], base: string, offers: Offer[] = []): Answer => {
  const allowed = libraryLinks(library, base)
  return { paragraphs: text.split(/\n+/).filter((p) => p.trim()).map((p) => withEmail(linkify(p, allowed, base))), stamps: [], sources: [], offers }
}
export const notOnRecord = (): Answer => ({ paragraphs: asParagraph(NOT_ON_RECORD_PLAIN), stamps: ["none"], sources: [] })
export const unavailable = (): Answer => ({ paragraphs: asParagraph(FIXED.UNAVAILABLE), stamps: [], sources: [], offers: ["message"] })

/** One card for each work, however many of its entries or passages were cited. A note and a full text of one work share its title. */
const cardKey = (e: LibraryEntry) => (e.stamp === "reading" ? e.title : e.stamp === "note" || e.stamp === "profile" ? e.id : e.source)

export const answerText = (a: Answer) => a.paragraphs.map((p) => p.map((s) => s.t).join("")).join("\n\n")

/** A sentence about where the answer comes from, which the label beside it says already. */
const ON_ITS_ORIGIN = /\bgeneral knowledge\b|\bnot about Asif\b/i

/** The reply without the mark that says it comes from general knowledge, and whether it had one or said so in words. */
function unmark(blocks: ReplyBlock[]): { blocks: ReplyBlock[]; general: boolean } {
  const first = blocks.findIndex((b) => b.text.trim())
  if (first < 0) return { blocks, general: false }
  if (!blocks[first]!.text.trimStart().startsWith(GENERAL_MARK)) {
    const text = textOf(blocks)
    if (isCited(blocks) || !/\bgeneral knowledge\b/i.test(text) || fixedReply(text)) return { blocks, general: false }
    const rest = text.split(/(?<=[.!?])\s+/).filter((s) => !ON_ITS_ORIGIN.test(s))
    return rest.length ? { blocks: [{ text: rest.join(" ") }], general: true } : { blocks, general: false }
  }
  return { blocks: blocks.map((b, i) => (i === first ? { ...b, text: b.text.trimStart().slice(GENERAL_MARK.length).trimStart() } : b)), general: true }
}

const textOf = (blocks: ReplyBlock[]) => blocks.map((b) => b.text).join("")
const isCited = (blocks: ReplyBlock[]) => blocks.some((b) => b.citations?.length)

/** General knowledge may go without sources only while it is short and says nothing about Asif. */
const isGeneral = (blocks: ReplyBlock[], general: boolean) => {
  const text = textOf(blocks)
  return general && !isCited(blocks) && words(text).length <= MAX_GENERAL_WORDS && !/\b(asif|khan)\b|আসিফ/i.test(text)
}

/** A long reply that cites nothing can't be checked, so visitors never see it. A fixed reply is short, or safe at any length. */
const unsupported = (text: string, fixed: Fixed | null) => words(text).length > MAX_UNCITED_WORDS && fixed !== "DISTRESS" && !/\b988\b/.test(text)

const bare = (s: string) => s.toLowerCase().normalize("NFKC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

const isBook = (e: LibraryEntry) => e.stamp === "reading" && !!e.pages
const isReading = (e: LibraryEntry) => e.stamp === "reading" && e.id !== READING_LIST_ID

/** The first run of so many words that a reply shares with one of these sources, or null. */
export function sharedRun(text: string, sources: LibraryEntry[], length: number): string | null {
  const said = bare(text)
  const theirs = sources.map((e) => ` ${bare(e.paragraphs.join(" ")).join(" ")} `)
  for (let i = 0; i + length <= said.length; i++) {
    const run = said.slice(i, i + length).join(" ")
    if (theirs.some((t) => t.includes(` ${run} `))) return run
  }
  return null
}

export type Fault = { kind: "sources" } | { kind: "copied"; /** The words that are too close to a source. */ run: string }

/** Why a reply is worth asking for once more. Null when it is fine as it is. */
export function faultIn(raw: ReplyBlock[], library: LibraryEntry[]): Fault | null {
  const { blocks, general } = unmark(raw)
  const text = textOf(blocks)
  if (!isCited(blocks) && !isGeneral(blocks, general) && unsupported(text, fixedReply(text))) return { kind: "sources" }
  const run = sharedRun(text, library.filter(isReading), CLOSE_WORDS)
  return run === null ? null : { kind: "copied", run }
}

/** Leaves one mark at the end of a run of claims in a paragraph that rest on the same sources. */
function thinRefs(line: Segment[]): Segment[] {
  const marks = line.filter((s) => s.refs)
  return line.filter((s) => !s.refs || marks[marks.indexOf(s) + 1]?.refs!.join() !== s.refs.join())
}

/** Returns null when the reply holds no text at all. */
export function composeAnswer(raw: ReplyBlock[], library: LibraryEntry[], base: string): Answer | null {
  const { blocks, general } = unmark(raw)
  if (sharedRun(textOf(blocks), library.filter(isBook), COPIED_WORDS)) return { paragraphs: asParagraph(FIXED.COPYRIGHT), stamps: [], sources: [] }
  const allowed = libraryLinks(library, base)
  const cited: LibraryEntry[] = []
  const keys: string[] = []
  const sources: SourceCard[] = []
  const pages: [number, number][][] = []
  const lines: Segment[][] = [[]]

  for (const block of blocks) {
    const refs = new Set<number>()
    for (const c of block.citations ?? []) {
      const e = c.type === "search_result_location" && c.search_result_index !== undefined ? library[c.search_result_index] : undefined
      if (!e) continue
      cited.push(e)
      let at = keys.indexOf(cardKey(e))
      const card = { title: e.work, authors: e.authors, year: e.year, link: e.source, stamp: e.stamp }
      if (at < 0) {
        at = keys.push(cardKey(e)) - 1
        sources.push(card)
        pages.push([])
      }
      // The full text knows more about a work than a note on it does.
      if (e.pages) {
        if (!pages[at]!.length) sources[at] = card
        pages[at]!.push(e.pages)
      }
      refs.add(at + 1)
    }
    const parts = plainMarkdown(block.text).split("\n")
    const end = parts.findLastIndex((p) => p.trim())
    parts.forEach((part, i) => {
      if (i) lines.push([])
      const line = lines[lines.length - 1]!
      const text = line.length ? part : lineStart(part)
      const mark = i === end && refs.size > 0
      line.push(...linkify(mark ? text.trimEnd() : text, allowed, base))
      if (mark) line.push({ t: "", refs: [...refs].sort((a, b) => a - b) }, { t: text.slice(text.trimEnd().length) })
    })
  }

  const paragraphs = lines.filter((l) => l.some((s) => s.t.trim())).map((l) => thinRefs(withEmail(l.filter((s) => s.t || s.refs))))
  if (!paragraphs.length) return null
  const answer: Answer = { paragraphs, stamps: [], sources: sources.map((s, i) => (pages[i]!.length ? { ...s, pages: pageRange(pages[i]!) } : s)) }
  const text = answerText(answer)
  const fixed = fixedReply(text)
  if (fixed && OFFERS[fixed]) answer.offers = OFFERS[fixed]

  if (!cited.length) {
    if (isGeneral(blocks, general)) return { ...answer, stamps: ["general"] }
    if (unsupported(text, fixed)) return notOnRecord()
    answer.stamps = fixed && fixed !== "NOT_ON_RECORD" ? [] : ["none"]
    return answer
  }
  const stamps = new Set<Stamp>(cited.map((e) => e.stamp))
  if (fixed === "NOT_ON_RECORD" || SAYS_NOTHING_ON_RECORD.test(text)) stamps.add("none")
  answer.stamps = ORDER.filter((s) => stamps.has(s))
  return answer
}
