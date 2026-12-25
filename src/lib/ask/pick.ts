/**
 * What goes to the AI with one question. Site content and approved entries
 * always go. Notes on books and articles are many, so a list of all of them
 * always goes, and only the few that match the question go in full. Passages
 * from the full texts are found separately (texts.ts).
 */
import { absoluteUrl } from "@/lib/content"

import { ASK_PATH, entryTokens, libraryTokens, READING_LIST_ID, type LibraryEntry } from "./model"

/** Notes sent in full with one question. */
export const MAX_NOTES = 4

const isNote = (e: LibraryEntry) => e.stamp === "reading"
/** Titles in one paragraph of the list, so that a citation points at a few lines. */
const LIST_CHUNK = 20

/** The titles of everything by others, which answers "which books are in Asif's library?". */
function readingList(notes: LibraryEntry[], texts: string[]): LibraryEntry {
  const titles = [...new Set([...notes.map((e) => e.title), ...texts])].sort((a, b) => a.localeCompare(b, "en"))
  const paragraphs = [`Asif's library holds ${titles.length} books, articles and reports by other authors. This list gives the titles only. Passages and notes that match the question follow separately.`]
  for (let i = 0; i < titles.length; i += LIST_CHUNK) paragraphs.push(titles.slice(i, i + LIST_CHUNK).join("; "))
  return { id: READING_LIST_ID, stamp: "reading", title: "Books and articles in Asif's library", work: "Books and articles in Asif's library", source: absoluteUrl(ASK_PATH), paragraphs, authors: "", year: "" }
}

/** The part of the library that goes with every question, in an order that does not change between questions. `texts` names the works held in full. */
export function alwaysSent(library: LibraryEntry[], texts: string[] = []): LibraryEntry[] {
  const notes = library.filter(isNote)
  return [...library.filter((e) => !isNote(e)), ...(notes.length || texts.length ? [readingList(notes, texts)] : [])]
}

const COMMON = new Set(
  "about also and any anything are argue argues article articles asif asifs author authors book books can could did does for from give has have her him his how into its khan many more new not paper papers people read reading say says she tell that the their them there they this was were what when where which who why will with work works would write written you your".split(" "),
)
/** Words of three letters or more, cut short so that "democracies" meets "democratic" and "backslide" meets "backsliding". */
const stems = (s: string) =>
  (s.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "").match(/\bai\b|[\p{L}\p{N}]{3,}/gu) ?? [])
    .filter((w) => !COMMON.has(w))
    .map((w) => w.replace(/(?:ies|ing|ed|es|s|y)$/, "").slice(0, 7))
    .filter((w) => w.length > 1)

/** The notes closest to what was asked, best first. Rare words count more, and words in the title most. */
export function matchingNotes(library: LibraryEntry[], question: string, earlier: string[] = []): LibraryEntry[] {
  const notes = library.filter(isNote).map((e) => ({ e, title: new Set(stems(e.title)), all: new Set(stems(`${e.title} ${e.paragraphs.join(" ")}`)) }))
  const weigh = (words: Set<string>, n: (typeof notes)[number]) =>
    [...words].reduce((sum, w) => {
      if (!n.all.has(w)) return sum
      const rarity = Math.log(1 + notes.length / notes.filter((o) => o.all.has(w)).length)
      return sum + rarity * (n.title.has(w) ? 2 : 1)
    }, 0)
  const now = new Set(stems(question))
  // "What does she argue in it?" only makes sense with the question before it.
  const before = new Set(stems(earlier.slice(-2).join(" ")))
  return notes
    .map((n) => ({ e: n.e, score: weigh(now, n) + weigh(before, n) / 3 }))
    .filter((n) => n.score > 0)
    .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title, "en"))
    .slice(0, MAX_NOTES)
    .map((n) => n.e)
}

/** Room the longest possible set of notes would take. */
export const notesTokens = (library: LibraryEntry[]) =>
  library
    .filter(isNote)
    .map(entryTokens)
    .sort((a, b) => b - a)
    .slice(0, MAX_NOTES)
    .reduce((a, b) => a + b, 0)

export const alwaysTokens = (library: LibraryEntry[], texts: string[] = []) => libraryTokens(alwaysSent(library, texts))
