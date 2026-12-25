import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { contentEntries } from "@/lib/ask/entries"
import { estimateTokens, libraryTokens, MAX_LIBRARY_TOKENS, MAX_READING_CHARS, type WrittenDetails } from "@/lib/ask/model"
import { approveDrafts, entryProblem, importDrafts, readLibrary, readWritten, removeEntry, saveEntry } from "@/lib/ask/store"
import { alwaysTokens } from "@/lib/ask/pick"
import { absoluteUrl, content, publications } from "@/lib/content"
import { isManuscript } from "@/lib/publication"

const note: WrittenDetails = { kind: "note", title: "A view", text: "First paragraph.\n\nSecond paragraph.", publication: null, links: [], starter: "" }
const auto = contentEntries({ ...content, publications }, absoluteUrl)

describe("entries from the site's content", () => {
  it("gives unpublished papers a title, status and presentation, and nothing else", () => {
    for (const p of publications.filter(isManuscript)) {
      const e = auto.find((x) => x.id === p.id)!
      expect(e.stamp).toBe("status")
      expect(e.paragraphs).toEqual([
        `Unpublished paper: “${p.title}”. Current status: ${p.status}.${p.presentation ? ` ${p.presentation}.` : ""}`,
      ])
    }
  })
  it("names every author of published work and links to it", () => {
    for (const p of publications.filter((x) => !isManuscript(x))) {
      const e = auto.find((x) => x.id === p.id)!
      expect(e.stamp).toBe(p.type === "dataset" ? "dataset" : "published")
      for (const a of p.authors) expect(e.paragraphs[0]).toContain(a)
      expect(e.paragraphs.join(" ")).toContain(p.doi)
    }
  })
  it("leaves out the email address, home city and phone", () => {
    const all = JSON.stringify(auto)
    expect(all).not.toContain("@")
    expect(all).not.toContain(content.site.contact.location.split(",")[0])
    expect(all).not.toMatch(/\bCV\b/)
  })
  it("fits well inside the limit", () => expect(libraryTokens(auto)).toBeLessThan(MAX_LIBRARY_TOKENS / 3))
})

describe("size estimate", () => {
  it("counts Bengali far higher than English", () => {
    expect(estimateTokens("a".repeat(330))).toBe(100)
    expect(estimateTokens("বাংলা".repeat(20))).toBe(100)
  })
})

describe("entry rules", () => {
  it.each([
    [{ title: "" }, /title/],
    [{ text: "Write to me@example.com" }, /email/],
    [{ text: `He lives in ${content.site.contact.location}` }, /home city/],
    [{ text: `See ${publications.find(isManuscript)!.title}` }, /unpublished/],
    [{ kind: "article" as const }, /Choose the published paper/],
    [{ kind: "dataset" as const, publication: "p0" }, /Choose the dataset/],
    [{ kind: "article" as const, publication: publications.find(isManuscript)!.id }, /Unpublished papers/],
    [{ links: ["javascript:alert(1)"] }, /https/],
    [{ kind: "reading" as const, text: "a".repeat(MAX_READING_CHARS + 1) }, /own words/],
  ])("refuses %o", (change, message) => expect(entryProblem({ ...note, ...change })).toMatch(message))
  it("accepts a plain note", () => expect(entryProblem(note)).toBeNull())
  it("accepts Asif's own public address", () => expect(entryProblem({ ...note, text: `Write to ${content.site.contact.email}` })).toBeNull())
})

describe("library store", () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "ask-"))
    vi.stubEnv("ASK_DIR", dir)
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))
  const written = async () => (await readLibrary()).filter((e) => e.id.startsWith("written-"))

  it("loads approved entries only", async () => {
    expect(await saveEntry(null, note, false)).toBeNull()
    expect(await written()).toEqual([])
    const { id } = (await readWritten())[0]!
    expect(await saveEntry(id, note, true)).toBeNull()
    expect(await written()).toMatchObject([{ stamp: "note", paragraphs: ["First paragraph.", "Second paragraph."] }])
    await saveEntry(id, note, false)
    expect(await written()).toEqual([])
  })
  it("imports as drafts whatever the file says, and never overwrites", async () => {
    const file = [{ ...note, id: "about", state: "approved" }, { ...note, title: "" }]
    expect(await importDrafts(file)).toMatchObject({ added: 1, skipped: 0, problems: [expect.stringContaining("title")] })
    expect(await written()).toEqual([])
    await saveEntry("about", { ...note, title: "Mine" }, true)
    expect(await importDrafts(file)).toMatchObject({ added: 0, skipped: 1 })
    expect((await readWritten())[0]).toMatchObject({ title: "Mine", state: "approved" })
    expect((await importDrafts({})).problems).toHaveLength(1)
  })
  it("refuses an approval that would pass the size limit, but keeps drafts", async () => {
    const big = { ...note, text: "ক ".repeat(9000) }
    expect(await saveEntry(null, big, true)).toBeNull()
    for (let i = 0; i < 3; i++) await saveEntry(null, big, true)
    expect(await saveEntry(null, big, true)).toMatch(/over the limit/)
    expect(await saveEntry(null, big, false)).toBeNull()
    expect(libraryTokens(await readLibrary())).toBeLessThanOrEqual(MAX_LIBRARY_TOKENS)
  })
  it("approves many at once, but not a draft that changed since it was read", async () => {
    await importDrafts(["a", "b", "c"].map((id) => ({ ...note, id, title: id })))
    const seen = (await readWritten()).map(({ id, updated }) => ({ id, updated }))
    await saveEntry("b", { ...note, title: "b2" }, false, new Date(Date.now() + 1000))
    expect(await approveDrafts([...seen, { id: "gone", updated: "" }])).toEqual({ approved: 2, problems: [expect.stringContaining("b2: This draft changed")] })
    expect((await written()).map((e) => e.title).sort()).toEqual(["a", "c"])
    expect(await approveDrafts(seen)).toMatchObject({ approved: 0 })
  })
  it("stops approving at the size limit", async () => {
    await importDrafts(Array.from({ length: 4 }, (_, i) => ({ ...note, id: `big${i}`, text: "ক ".repeat(9000) })))
    const result = await approveDrafts((await readWritten()).map(({ id, updated }) => ({ id, updated })))
    expect(result.problems.length).toBeGreaterThan(0)
    expect(result.approved + result.problems.length).toBe(4)
    expect(alwaysTokens(await readLibrary())).toBeLessThanOrEqual(MAX_LIBRARY_TOKENS)
  })
  it("skips damaged files, unknown ids and paths outside the folder", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    await saveEntry(null, note, true)
    await writeFile(join(dir, "library", "broken.json"), "{")
    expect(await written()).toHaveLength(1)
    expect(await saveEntry("../x", note, true)).toMatch(/does not exist/)
    expect(await saveEntry("missing", note, true)).toMatch(/was removed/)
    await removeEntry("../library/broken")
    expect(await readdir(join(dir, "library"))).toContain("broken.json")
  })
})
