import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { currentCv } from "@/lib/cv-store"

const version = "00000000-0000-4000-8000-000000000000"
let root: string

function store(pointer: object) {
  writeFileSync(join(root, "current.json"), JSON.stringify({ version, pages: 3, ...pointer }))
}

describe("the CV's last updated date", () => {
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

  it("is the recorded upload time", async () => {
    store({ updated: "2027-01-05T15:00:00.000Z" })
    expect((await currentCv())?.updated?.toISOString()).toBe("2027-01-05T15:00:00.000Z")
  })
  it("falls back to the stored file's time when none was recorded, or it is unreadable", async () => {
    store({})
    expect((await currentCv())?.updated?.toISOString()).toBe("2026-12-10T18:00:00.000Z")
    store({ updated: "soon" })
    expect((await currentCv())?.updated?.toISOString()).toBe("2026-12-10T18:00:00.000Z")
  })
})
