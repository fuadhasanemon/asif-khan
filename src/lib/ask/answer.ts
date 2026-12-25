/**
 * Checks a finished reply before anyone sees it. The stamp comes from the
 * entries the reply cites; the model has no say in it. Everything here returns
 * plain text and known links, never HTML.
 */
import site from "@content/site.json"

import type { LibraryEntry, Offer, Stamp } from "./model"
import { FIXED, NOT_ON_RECORD_PLAIN, OFFERS, type Fixed } from "./prompt"

/** Part of an answer: plain text, perhaps a link. */
export type Segment = { t: string; href?: string }
export type SourceCard = { title: string; authors: string; year: string; link: string; stamp: Stamp }
export type Answer = { paragraphs: Segment[][]; stamps: Stamp[]; sources: SourceCard[]; offers?: Offer[] }

/** The parts of an API text block this code reads. */
export type ReplyBlock = { text: string; citations?: { type: string; search_result_index?: number }[] | null }

export const MAX_UNCITED_WORDS = 60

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
    for (const url of [e.source, ...(e.paragraphs.join("\n").match(/https:\/\/[^\s<>"'“”‘’)\]]+/g) ?? [])]) {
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

const plainMarkdown = (s: string) => s.replace(/\*\*|__|`/g, "")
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
  /\bnot on (the |his |asif's )?record\b|\bnothing on (the |his )?record\b|\brecord (holds|contains|has|lists) no\b|\bno record of\b|\bcan(?:no|'|’)t find\b|\brecord (?:does not|doesn['’]t) (?:say|show|hold|contain|include|list|mention)\b|\bhas not published (?:a|any) (?:position|view)\b/i

const ORDER: Stamp[] = ["published", "dataset", "note", "status", "profile", "reading", "none"]

const asParagraph = (t: string): Segment[][] => [[{ t }]]
/** A reply written in advance, which needs no model. */
export const readyAnswer = (text: string, library: LibraryEntry[], base: string, offers: Offer[] = []): Answer => {
  const allowed = libraryLinks(library, base)
  return { paragraphs: text.split(/\n+/).filter((p) => p.trim()).map((p) => withEmail(linkify(p, allowed, base))), stamps: [], sources: [], offers }
}
export const notOnRecord = (): Answer => ({ paragraphs: asParagraph(NOT_ON_RECORD_PLAIN), stamps: ["none"], sources: [] })
export const unavailable = (): Answer => ({ paragraphs: asParagraph(FIXED.UNAVAILABLE), stamps: [], sources: [], offers: ["message"] })

/** One card for each work, however many of its entries were cited. */
const cardKey = (e: LibraryEntry) => (e.stamp === "note" || e.stamp === "profile" || e.stamp === "reading" ? e.id : e.source)

export const answerText = (a: Answer) => a.paragraphs.map((p) => p.map((s) => s.t).join("")).join("\n\n")

/** A long reply that cites nothing can't be checked, so visitors never see it. A fixed reply is short, or safe at any length. */
const unsupported = (text: string, fixed: Fixed | null) => words(text).length > MAX_UNCITED_WORDS && fixed !== "DISTRESS" && !/\b988\b/.test(text)

/** True when the reply would be replaced for want of a source, so that the question is worth asking once more. */
export function lacksSources(blocks: ReplyBlock[]): boolean {
  const text = blocks.map((b) => b.text).join("")
  return !blocks.some((b) => b.citations?.length) && unsupported(text, fixedReply(text))
}

/** Returns null when the reply holds no text at all. */
export function composeAnswer(blocks: ReplyBlock[], library: LibraryEntry[], base: string): Answer | null {
  const allowed = libraryLinks(library, base)
  const cited: LibraryEntry[] = []
  const keys: string[] = []
  const sources: SourceCard[] = []
  const lines: Segment[][] = [[]]

  for (const block of blocks) {
    for (const c of block.citations ?? []) {
      const e = c.type === "search_result_location" && c.search_result_index !== undefined ? library[c.search_result_index] : undefined
      if (!e) continue
      cited.push(e)
      if (keys.includes(cardKey(e))) continue
      keys.push(cardKey(e))
      sources.push({ title: e.work, authors: e.authors, year: e.year, link: e.source, stamp: e.stamp })
    }
    const parts = plainMarkdown(block.text).split("\n")
    parts.forEach((part, i) => {
      if (i) lines.push([])
      const line = lines[lines.length - 1]!
      line.push(...linkify(line.length ? part : lineStart(part), allowed, base))
    })
  }

  const paragraphs = lines.filter((l) => l.some((s) => s.t.trim())).map(withEmail)
  if (!paragraphs.length) return null
  const answer: Answer = { paragraphs, stamps: [], sources }
  const text = answerText(answer)
  const fixed = fixedReply(text)
  if (fixed && OFFERS[fixed]) answer.offers = OFFERS[fixed]

  if (!cited.length) {
    if (unsupported(text, fixed)) return notOnRecord()
    answer.stamps = fixed && fixed !== "NOT_ON_RECORD" ? [] : ["none"]
    return answer
  }
  const stamps = new Set<Stamp>(cited.map((e) => e.stamp))
  if (fixed === "NOT_ON_RECORD" || SAYS_NOTHING_ON_RECORD.test(text)) stamps.add("none")
  answer.stamps = ORDER.filter((s) => stamps.has(s))
  return answer
}
