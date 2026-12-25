/** Shapes and rules of Asif's website assistant, shared by server and browser. */
export const ASK_TITLE = "Asif's AI assistant"
/** Used until another name or greeting is saved at /admin/ask. [name] stands for the name. */
export const DEFAULT_NAME = "AK-47"
export const DEFAULT_GREETING = "Hey, there! I’m [name]. An automated AI assistant, here on behalf of Asif Khan."
export const greetingText = (greeting: string, name: string) => greeting.replaceAll("[name]", name)
/** The page shows the greeting as a headline, up to the end of the sentence that gives the name, and a line below it. */
export function greetingParts(greeting: string, name: string): { headline: string; rest: string } {
  const [, headline, rest] = /^(.*?\[name\][.!?]+)(?:\s+(.*))?$/s.exec(greeting) ?? []
  return headline ? { headline: greetingText(headline, name), rest: greetingText(rest ?? "", name) } : { headline: name, rest: greetingText(greeting, name) }
}
export const ASK_PATH = "/ask"
/** Longest question, and what a request to /api/ask is checked against. */
export const MAX_QUESTION = 600

/** What an answer can rest on. "none" means nothing on record supports it. */
export const STAMPS = {
  published: "Published work",
  dataset: "Dataset",
  note: "Asif's note",
  status: "Status only",
  profile: "Profile",
  reading: "Asif's library",
  general: "General knowledge",
  none: "Not on record",
} as const
export type Stamp = keyof typeof STAMPS

/** What a visitor can hand over for Asif, each through a short form. */
export const REQUESTS = {
  meeting: "Request a meeting",
  collaboration: "Propose a collaboration",
  message: "Leave a message",
  direct: "Ask Asif Directly",
} as const
export type RequestKind = keyof typeof REQUESTS
/** What an answer offers next. */
export type Offer = RequestKind
export const REQUEST_LIMITS = { name: 100, email: 200, subject: 200, times: 400, details: 1500 }

/** The part of the library sent with every question has a hard size limit. Of the reading notes, only a list of titles counts. */
export const MAX_LIBRARY_TOKENS = 40_000
export const MAX_ENTRY_CHARS = 20_000
/** A reading note stays short: several go with one question, and it describes a work, never reproduces it. */
export const MAX_READING_CHARS = 1500
/** What an unpublished paper asks and how it works on it. Never what it finds, or where it was sent. */
export const MAX_MANUSCRIPT_CHARS = 900
export const READING_LIST_ID = "reading-list"
/** Most entries taken from one file, and approved in one go. */
export const MAX_BATCH = 500

/** The models Asif can choose between at /admin/ask. */
export const ANSWER_MODELS = {
  "claude-haiku-5-5": "Haiku 5.5: quick, well under a cent a question",
  "claude-sonnet-5-6": "Sonnet 5.6: a stronger reader, up to about 12 cents a question",
} as const
export type AnswerModel = keyof typeof ANSWER_MODELS
export const isAnswerModel = (v: unknown): v is AnswerModel => typeof v === "string" && Object.hasOwn(ANSWER_MODELS, v)

/** The kinds of entry written by hand, and the stamp each one gives. */
export const WRITTEN_KINDS = {
  article: { label: "Summary of a published paper", stamp: "published" },
  dataset: { label: "Notes on a dataset", stamp: "dataset" },
  note: { label: "My note or view", stamp: "note" },
  answer: { label: "Ready answer to a common question", stamp: "profile" },
  reading: { label: "Note on a book or article I have read", stamp: "reading" },
  about: { label: "About this assistant", stamp: "profile" },
  manuscript: { label: "What an unpublished paper asks, and how", stamp: "status" },
} as const satisfies Record<string, { label: string; stamp: Stamp }>
export type WrittenKind = keyof typeof WRITTEN_KINDS

export type WrittenDetails = {
  kind: WrittenKind
  title: string
  text: string
  /** The publication this entry explains; required for papers, published or not, and datasets. */
  publication: string | null
  /** Extra addresses an answer may link to. */
  links: string[]
  /** Optional second wording of a ready answer's question. */
  starter: string
}
export type WrittenEntry = WrittenDetails & { id: string; state: "draft" | "approved"; updated: string; approved: string | null }

/** One entry as the assistant receives it. Each paragraph can be cited on its own. */
export type LibraryEntry = {
  id: string
  stamp: Exclude<Stamp, "none" | "general">
  title: string
  /** Title on the source card: the paper or dataset an entry belongs to, or the entry's own title. */
  work: string
  source: string
  paragraphs: string[]
  authors: string
  year: string
  /** Set on a passage from a full text: its first and last page, counted from the front of the PDF. */
  pages?: [number, number]
}

/** Title as the model sees it. A passage also says where it stands. */
export const sentTitle = (e: LibraryEntry) => (e.pages ? `${e.title}, PDF ${pageRange([e.pages])}` : e.title)

/** "page 4" or "pages 4–5, 12", in order and without repeats. */
export function pageRange(ranges: [number, number][]): string {
  const merged: [number, number][] = []
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    const last = merged.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  const text = merged.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ")
  return `${merged.length === 1 && merged[0]![0] === merged[0]![1] ? "page" : "pages"} ${text}`
}

const LATIN = /[\u0000-\u024f\u2000-\u206f]/g

/**
 * A deliberately high guess at the number of tokens: English runs at about four
 * characters a token, Bengali and other scripts at about one.
 */
export function estimateTokens(text: string): number {
  const latin = text.match(LATIN)?.length ?? 0
  return Math.ceil(latin / 3.3 + (text.length - latin))
}

/** Tokens around each search result block (its type, source and title fields). */
const ENTRY_OVERHEAD = 40
export const entryTokens = (e: Pick<LibraryEntry, "title" | "source" | "paragraphs">) =>
  ENTRY_OVERHEAD + estimateTokens(`${e.title} ${e.source} ${e.paragraphs.join("\n")}`)
export const libraryTokens = (entries: LibraryEntry[]) => entries.reduce((n, e) => n + entryTokens(e), 0)

export const paragraphsOf = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
