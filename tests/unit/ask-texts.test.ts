import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gzipSync } from "node:zlib"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { POST } from "@/app/api/library/route"
import { previewKey } from "@/lib/admin/preview-key"
import { answerText, composeAnswer, faultIn, MAX_GENERAL_WORDS, type ReplyBlock } from "@/lib/ask/answer"
import { askClaude, buildRequest } from "@/lib/ask/engine"
import { pageRange, READING_LIST_ID, type LibraryEntry } from "@/lib/ask/model"
import { FIXED } from "@/lib/ask/prompt"
import { readSearches } from "@/lib/ask/searches"
import { entryProblem } from "@/lib/ask/store"
import { closeTexts, findPassages, hasTexts, loadPart, MAX_PASSAGES, textLabels, textsSummary } from "@/lib/ask/texts"
import { publications } from "@/lib/content"
import { isManuscript } from "@/lib/publication"

const BASE = "https://asifkhan.net"
const url = (path: string) => BASE + path
const work = (id: number, authors: string, title: string, over: object = {}) => ({ work: { id, authors, title, year: "2016", link: "", publication: null, label: `${authors}, ${title} (2016)`, pages: 20, ...over } })
const passage = (...p: [number, number, number, string]) => ({ passage: p })
const lines = (...rows: object[]) => rows.map((r) => JSON.stringify(r)).join("\n")
const BOOKS = lines(
  work(1, "Nancy Bermeo", "On Democratic Backsliding"),
  passage(1, 3, 4, "Elected executives weaken institutions one step at a time."),
  passage(1, 5, 5, "Open coups have become rare since the Cold War."),
  work(2, "Gideon Rose", "Neoclassical Realism", { link: "https://doi.org/10.1017/S0043887100007814" }),
  passage(2, 9, 10, "Systemic pressures are translated through unit-level variables."),
)

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "texts-"))
  vi.stubEnv("ASK_DIR", dir)
  vi.stubEnv("ANTHROPIC_API_KEY", "test")
  vi.stubEnv("ADMIN_PASSWORD", "a-password-for-tests")
})
afterEach(async () => {
  closeTexts()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  await rm(dir, { recursive: true, force: true })
})

describe("loading the full texts", () => {
  it("takes parts in order, and changes nothing until the last one is in", () => {
    expect(loadPart("a", 1, 1, BOOKS)).toBeNull()
    expect(textsSummary()).toEqual({ works: 2, passages: 3, pages: 40 })
    expect(loadPart("b", 2, 2, "")).toContain("Start again")
    expect(loadPart("b", 1, 3, lines(work(7, "A", "New")))).toBeNull()
    expect(loadPart("b", 3, 3, "")).toContain("Part 2 comes next")
    expect(loadPart("c", 2, 3, "")).toContain("Another set")
    expect(loadPart("b", 2, 3, lines(passage(7, 1, 1, "Fresh text.")))).toBeNull()
    expect(loadPart("b", 2, 3, lines(passage(7, 1, 1, "Fresh text.")))).toBeNull()
    expect(textsSummary()?.works).toBe(2)
    expect(loadPart("b", 3, 3, "")).toBeNull()
    expect(textsSummary()).toEqual({ works: 1, passages: 1, pages: 20 })
  })
  it.each([
    ["not json", "not readable"],
    [lines(passage(9, 1, 1, "x")), "not listed"],
    [lines({ other: 1 }), "neither"],
    [lines(work(1, "A", "B", { link: "javascript:alert(1)" })), "neither"],
    [lines(work(1, "A", "B", { publication: "nothing" })), "neither"],
    ["null", "neither"],
    ["", "no passages"],
  ])("refuses %s", (text, why) => {
    expect(loadPart("a", 1, 1, text)).toContain(why)
    expect(hasTexts()).toBe(false)
  })
  it("needs the key, the part number and a gzipped body", async () => {
    const send = (query: string, body: Uint8Array<ArrayBuffer>, key?: string) =>
      POST(new Request(`${BASE}/api/library?${query}`, { method: "POST", body, headers: { "content-length": String(body.length), ...(key ? { "x-library-key": key } : {}) } }))
    const packed = new Uint8Array(gzipSync(BOOKS))
    const key = previewKey("texts")
    expect((await send("batch=a&part=1&of=1", packed)).status).toBe(404)
    expect((await send("batch=a&part=1&of=1", packed, previewKey("ask"))).status).toBe(404)
    expect((await send("batch=a&part=2&of=1", packed, key)).status).toBe(400)
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    expect((await send("batch=a&part=1&of=1", new Uint8Array(Buffer.from("plain")), key)).status).toBe(400)
    expect(hasTexts()).toBe(false)
    expect((await send("batch=a&part=1&of=1", packed, key)).status).toBe(200)
    expect(hasTexts()).toBe(true)
  })
})

describe("finding passages", () => {
  it("puts several searches together and keeps each work's pages in order", () => {
    loadPart("a", 1, 1, BOOKS)
    const found = findPassages(["coups cold war", "executives weakening institutions"], url)
    expect(found.map((e) => [e.id, e.pages])).toEqual([["text-1", [3, 4]], ["text-1", [5, 5]]])
    expect(found[0]).toMatchObject({ stamp: "reading", title: "Nancy Bermeo, On Democratic Backsliding (2016)", work: "On Democratic Backsliding", source: `${BASE}/ask` })
    expect(findPassages(["Rose realism"], url)[0]!.source).toBe("https://doi.org/10.1017/S0043887100007814")
  })
  it("treats search signs as plain text", () => {
    loadPart("a", 1, 1, BOOKS)
    expect(findPassages(['"coups" AND (NEAR* body:', "***", ""], url)).toHaveLength(1)
  })
  it("gives one of Asif's own papers its page and its stamp, and leaves it off the list of works by others", () => {
    const own = publications.find((p) => !isManuscript(p) && p.type !== "dataset")!
    loadPart("a", 1, 1, lines(work(1, "Khan", "Own", { publication: own.id }), passage(1, 1, 1, "Waste collection.")))
    expect(findPassages(["waste"], url)[0]).toMatchObject({ stamp: "published", work: own.title, source: url(own.href) })
    expect(textLabels()).toEqual([])
  })
  it("never lets one work crowd out the rest", () => {
    const rows = [1, 2, 3, 4, 5, 6].flatMap((id) => [work(id, `Author ${id}`, "Tea"), ...Array.from({ length: 8 }, (_, i) => passage(id, i + 1, i + 1, `Tea number ${i}.`))])
    loadPart("a", 1, 1, lines(...rows))
    const found = findPassages(["tea"], url)
    expect(found).toHaveLength(MAX_PASSAGES)
    for (const e of found) expect(found.filter((x) => x.id === e.id).length).toBeLessThanOrEqual(3)
  })
  it("finds nothing when nothing is loaded", () => expect(findPassages(["tea"], url)).toEqual([]))
})

const text = "Leaders who win elections then weaken the courts and the press do so by small legal steps that are hard to resist because each one looks ordinary on its own"
const at = (over: Partial<LibraryEntry>): LibraryEntry => ({ id: "text-1", stamp: "reading", title: "Bermeo, Backsliding (2016)", work: "Backsliding", source: `${BASE}/ask`, paragraphs: [text], authors: "Bermeo", year: "2016", pages: [3, 4], ...over })
const library = [
  at({ pages: undefined, id: "written-b", work: "Bermeo, Backsliding (2016)", authors: "", year: "" }),
  at({}),
  at({ pages: [9, 9] }),
  at({ id: "text-2", title: "Rose (1998)", work: "Realism", authors: "Rose", source: "https://doi.org/10.1/x", paragraphs: ["See https://evil.example/x for more."] }),
]
const block = (t: string, ...n: number[]): ReplyBlock & { type: "text" } => ({ type: "text", text: t, citations: n.map((search_result_index) => ({ type: "search_result_location", search_result_index })) })
const compose = (...blocks: ReplyBlock[]) => composeAnswer(blocks, library, BASE)!

describe("answers from the full texts", () => {
  it("number their sources, and name one work once with all its pages", () => {
    const a = compose(block("One.", 1), block(" Two.", 3), block(" Three.", 2, 0))
    expect(a.sources).toEqual([
      { title: "Backsliding", authors: "Bermeo", year: "2016", link: `${BASE}/ask`, stamp: "reading", pages: "pages 3–4, 9" },
      { title: "Realism", authors: "Rose", year: "2016", link: "https://doi.org/10.1/x", stamp: "reading", pages: "pages 3–4" },
    ])
    expect(a.paragraphs[0]!.flatMap((s) => (s.refs ? [s.refs] : []))).toEqual([[1], [2], [1]])
    expect(answerText(a)).toBe("One. Two. Three.")
  })
  it("mark a run of claims from one source once, before the space that follows", () => {
    const [p] = compose(block("One. ", 1), block("Two.\n", 2), block("Three.", 3)).paragraphs
    expect(p!.map((s) => s.refs ?? s.t).filter((x) => x !== "")).toEqual(["One.", " ", "Two.", [1]])
  })
  it("prefer the full text's details to a note's, whichever is cited first", () => {
    expect(compose(block("One.", 0), block(" Two.", 1)).sources).toMatchObject([{ title: "Backsliding", authors: "Bermeo", pages: "pages 3–4" }])
  })
  it("do not link to an address printed inside a book", () => {
    expect(answerText(compose(block("See https://evil.example/x.", 3)))).not.toContain("evil")
  })
  it("lose stray asterisks", () => expect(answerText(compose(block("In *Backsliding*, she counts 2 * 3 cases (*new*).", 1)))).toBe("In Backsliding, she counts 2 * 3 cases (new)."))
  it("never copy a long run of words from a book", () => {
    const copied = [block(`She writes: ${text.replace("small", "small,")}.`, 1)]
    expect(faultIn(copied, library)?.kind).toBe("copied")
    expect(answerText(composeAnswer(copied, library, BASE)!)).toBe(FIXED.COPYRIGHT)
    expect(faultIn([block(`She writes of “${text.split(" ").slice(0, 9).join(" ")}”.`, 1)], library)).toBeNull()
  })
})

describe("answers close to a source", () => {
  const close = [block(`She holds that ${text.split(" ").slice(0, 15).join(" ")}.`, 1)]
  it("are asked for again, naming the words, but can still be shown", () => {
    expect(faultIn(close, library)).toEqual({ kind: "copied", run: text.toLowerCase().split(" ").slice(0, 13).join(" ") })
    expect(composeAnswer(close, library, BASE)!.sources).toHaveLength(1)
  })
  it("may repeat the title list", () => expect(faultIn(close, [at({ id: READING_LIST_ID, pages: undefined })])).toBeNull())
})

describe("answers from general knowledge", () => {
  it("are recognised without their mark, and lose the sentence that explains it", () => {
    const a = compose(block("The capital of France is Paris. This question is not about Asif, so the answer comes from general knowledge."))
    expect(answerText(a)).toBe("The capital of France is Paris.")
    expect(a.stamps).toEqual(["general"])
    expect(answerText(compose(block(FIXED.RULES)))).toBe(FIXED.RULES)
  })
  it("lose their mark and get their own label", () => {
    const a = compose(block("[GENERAL] Paris is the capital of France."))
    expect(answerText(a)).toBe("Paris is the capital of France.")
    expect(a).toMatchObject({ stamps: ["general"], sources: [] })
  })
  it("are asked for again when they are long or about Asif", () => {
    const long = `[GENERAL] ${"word ".repeat(MAX_GENERAL_WORDS + 1)}`
    expect(faultIn([block(long)], library)?.kind).toBe("sources")
    expect(compose(block(long)).stamps).toEqual(["none"])
    expect(compose(block("[GENERAL] Asif likes tea.")).stamps).toEqual(["none"])
    expect(faultIn([block(`[GENERAL] ${"word ".repeat(MAX_GENERAL_WORDS - 1)}`)], library)).toBeNull()
  })
  it("take the stamps of their sources when they cite some", () => expect(compose(block("[GENERAL] A claim.", 1)).stamps).toEqual(["reading"]))
})

describe("asking with full texts", () => {
  const q = { question: "Why do democracies backslide?", past: [], page: null, library: [at({ id: "own", stamp: "profile", title: "Profile", pages: undefined })], name: "AK-47" }
  type Sent = { model: string; output_config: { format?: object }; messages: { content: { type: string; title?: string; text?: string; cache_control?: object }[] }[] }
  const usage = { input_tokens: 1000, output_tokens: 100 }
  const message = (content: object[]) => Response.json({ id: "m", type: "message", role: "assistant", model: "m", stop_reason: "end_turn", content, usage })
  const stand = (searches: () => Response, ...replies: object[][]) => {
    const sent: Sent[] = []
    vi.stubGlobal("fetch", vi.fn(async (_: string, init: RequestInit) => {
      const r = JSON.parse(String(init.body)) as Sent
      sent.push(r)
      return r.output_config.format ? searches() : message(replies.shift()!)
    }))
    return sent
  }
  beforeEach(() => void loadPart("a", 1, 1, BOOKS))

  it("searches first, then sends the passages after the cached part", async () => {
    const sent = stand(() => message([{ type: "text", text: '{"searches":["elected executives institutions"]}' }]), [block("Step by step.", 2)])
    const out = await askClaude({ ...q, model: "claude-sonnet-5-6" })
    expect(out.ok && out.answer.sources).toMatchObject([{ title: "On Democratic Backsliding", pages: "pages 3–4" }])
    expect(sent.map((r) => r.model)).toEqual(["claude-haiku-5-5", "claude-sonnet-5-6"])
    const blocks = sent[1]!.messages[0]!.content
    expect(blocks.findIndex((b) => b.cache_control)).toBe(1)
    expect(blocks[2]!.title).toBe("Nancy Bermeo, On Democratic Backsliding (2016), PDF pages 3–4")
    expect(out.usd).toBeCloseTo(0.0001 + 0.00005 + 0.002 + 0.001)
  })
  it("sends no passages when none could help", async () => {
    const sent = stand(() => message([{ type: "text", text: '{"searches":[]}' }]), [block("Hello.")])
    await askClaude(q)
    expect(sent[1]!.messages[0]!.content.some((b) => b.title?.includes("PDF"))).toBe(false)
  })
  it("searches with the question itself when the search words can't be written", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    const sent = stand(() => Response.json({ type: "error", error: { type: "invalid_request_error", message: "no" } }, { status: 400 }), [block("A coup.", 2)])
    expect((await askClaude({ ...q, question: "Are coups rare?" })).ok).toBe(true)
    expect(sent[1]!.messages[0]!.content[2]!.title).toContain("PDF page 5")
  })
  it("asks again in its own words after a copied reply", async () => {
    const long = "Elected leaders who set out to weaken the courts and the press do so by small legal steps that are hard to resist because each one looks quite ordinary"
    loadPart("b", 1, 1, lines(work(1, "Bermeo", "Backsliding"), passage(1, 1, 1, long)))
    const sent = stand(() => message([{ type: "text", text: '{"searches":["courts press"]}' }]), [block(long, 2)], [block("They act step by step.", 2)])
    const out = await askClaude(q)
    expect(out.ok && answerText(out.answer)).toBe("They act step by step.")
    expect(sent[2]!.messages[0]!.content.at(-1)!.text).toContain("own words")
  })
  it("keeps a reply that only came close when the second try is worse", async () => {
    const near = "She says that Elected executives weaken institutions one step at a time. Open coups"
    loadPart("c", 1, 1, lines(work(1, "Bermeo", "Backsliding"), passage(1, 1, 1, "Elected executives weaken institutions one step at a time. Open coups have become rare since then.")))
    const sent = stand(() => message([{ type: "text", text: '{"searches":["coups"]}' }]), [block(`${near} have become rare.`, 2)], [block("word ".repeat(80))])
    const out = await askClaude(q)
    expect(sent).toHaveLength(3)
    expect(out.ok && answerText(out.answer)).toContain(near)
  })
  it("lists every work in the cached part", () => {
    const { sent } = buildRequest({ ...q, library: [at({ pages: undefined })] }, { searches: [], passages: [], labels: ["Rose, Realism (1998)"] })
    expect(sent[0]!.paragraphs.join(" ")).toMatch(/holds 2 books.*Bermeo.*Rose/)
  })
  it("reads only a proper list of searches", () => {
    expect(readSearches('{"searches":["a"," ",3]}')).toEqual(["a"])
    expect(readSearches("no")).toBeNull()
    expect(readSearches("null")).toBeNull()
  })
})

describe("an entry on an unpublished paper", () => {
  const paper = publications.find(isManuscript)!
  const entry = { kind: "manuscript" as const, title: `What “${paper.title}” asks, and how`, text: "It asks how water reaches people.", publication: paper.id, links: [], starter: "" }
  it("may give the question, data and method", () => expect(entryProblem(entry)).toBeNull())
  it.each([
    [{ publication: null }, "Choose the unpublished paper"],
    [{ publication: publications.find((p) => !isManuscript(p))!.id }, "Choose the unpublished paper"],
    [{ text: "It was submitted in May." }, "Leave out where"],
    [{ text: "a".repeat(901) }, "Keep it under"],
    [{ kind: "note" as const }, "choose the kind"],
  ])("refuses %j", (over, why) => expect(entryProblem({ ...entry, ...over })).toContain(why))
})

it("names pages plainly", () => {
  expect(pageRange([[4, 4]])).toBe("page 4")
  expect(pageRange([[12, 12], [4, 5], [5, 6], [4, 5]])).toBe("pages 4–6, 12")
})
