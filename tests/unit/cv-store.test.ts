import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { currentCv, readCvPage } from "@/lib/cv-store"

const version = "00000000-0000-4000-8000-000000000000"
let root: string

function store(pointer: object) {
  writeFileSync(join(root, "current.json"), JSON.stringify({ version, pages: 3, ...pointer }))
}

describe("the stored CV", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "cv-store-"))
    mkdirSync(join(root, "versions", version), { recursive: true })
    const pdf = join(root, "versions", version, "cv.pdf")
    writeFileSync(pdf, "%PDF-")
    utimesSync(pdf, new Date("2026-12-10T18:00:00Z"), new Date("2026-12-10T18:00:00Z"))
    vi.stubEnv("CV_DATA_DIR", root)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(root, { recursive: true, force: true })
  })

  it("was last updated at the recorded upload time", async () => {
    store({ updated: "2027-01-05T15:00:00.000Z" })
    expect((await currentCv())?.updated?.toISOString()).toBe("2027-01-05T15:00:00.000Z")
  })
  it("falls back for the date to the stored file's time when none was recorded, or it is unreadable", async () => {
    store({})
    expect((await currentCv())?.updated?.toISOString()).toBe("2026-12-10T18:00:00.000Z")
    store({ updated: "soon" })
    expect((await currentCv())?.updated?.toISOString()).toBe("2026-12-10T18:00:00.000Z")
  })
  it("serves a page as a smaller picture with the same pixels, and nothing outside the CV", async () => {
    store({})
    expect(await readCvPage(1)).toBeNull()
    const pixels = Buffer.from(Array.from({ length: 60 * 80 * 3 }, (_, i) => (i % 7 ? 250 : (i * 13) % 256)))
    const png = await sharp(pixels, { raw: { width: 60, height: 80, channels: 3 } }).png().toBuffer()
    writeFileSync(join(root, "versions", version, "page-1.png"), png)
    // The missing page was not remembered as missing.
    const page = (await readCvPage(1))!
    expect((await sharp(page).metadata()).format).toBe("webp")
    expect((await sharp(page).removeAlpha().raw().toBuffer()).equals(pixels)).toBe(true)
    for (const n of [0, 2, 4, 1.5, NaN]) expect(await readCvPage(n)).toBeNull()
  })
})
