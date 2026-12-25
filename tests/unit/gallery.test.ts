import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.stubEnv("ADMIN_PASSWORD", "unit-test-password")

import { byEvent, detailsProblem, MAX_PHOTOS } from "@/lib/gallery/model"
import { previewKey, validPreviewKey } from "@/lib/admin/preview-key"
import { renderPhoto } from "@/lib/gallery/render"
import { addPhoto, editPhoto, galleryIsPublic, readGallery, readPhoto, removePhoto, setVisibility } from "@/lib/gallery/store"

/** A camera-like JPEG: stored sideways, with a camera name and a location. */
const phonePhoto = (width = 2000, height = 1500) =>
  sharp({ create: { width, height, channels: 3, background: "#567" } })
    .withExif({ IFD0: { Model: "TestPhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 28/1 0/1" } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()

const about = { event: "MPSA Conference", date: "2026-04-10", place: "Chicago", caption: "" }

describe("photo processing", () => {
  it("turns the photo upright, resizes it and drops every hidden tag", async () => {
    const upload = await phonePhoto()
    expect((await sharp(upload).metadata()).exif?.includes("TestPhone")).toBe(true)
    const out = (await renderPhoto(upload))!
    expect(out.files.map((f) => f.width)).toEqual([640, 1080, 1500])
    expect([out.width, out.height]).toEqual([1500, 2000])
    for (const f of out.files) {
      const meta = await sharp(f.bytes).metadata()
      expect(meta).toMatchObject({ format: "webp", width: f.width })
      expect(meta.exif ?? meta.xmp ?? meta.iptc ?? meta.orientation).toBeUndefined()
    }
  })
  it("refuses files that are not photos", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    expect(await renderPhoto(Buffer.from("not a photo"))).toBeNull()
    expect(await renderPhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'))).toBeNull()
  })
})

describe("gallery store", () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "gallery-"))
    vi.stubEnv("GALLERY_DIR", dir)
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))
  const small = async () => (await renderPhoto(await phonePhoto(40, 30)))!

  it("is public only when switched to everyone and not empty", async () => {
    expect(await galleryIsPublic()).toBe(false)
    await setVisibility("everyone")
    expect(await galleryIsPublic()).toBe(false)
    await addPhoto(await small(), about)
    expect(await galleryIsPublic()).toBe(true)
    await setVisibility("me")
    expect(await galleryIsPublic()).toBe(false)
  })
  it("stays hidden without storage", async () => {
    vi.stubEnv("GALLERY_DIR", "")
    expect(await galleryIsPublic()).toBe(false)
    await expect(setVisibility("everyone")).rejects.toThrow("GALLERY_DIR")
  })
  it("keeps simultaneous uploads, stops at the limit, edits and removes", async () => {
    const image = await small()
    const added = await Promise.all(Array.from({ length: MAX_PHOTOS + 1 }, () => addPhoto(image, about)))
    expect(added.filter(Boolean)).toHaveLength(MAX_PHOTOS)
    const [first] = (await readGallery()).photos
    await editPhoto(first!.id, { ...about, caption: "  Panel   on migration " })
    expect((await readGallery()).photos[0]!.caption).toBe("Panel on migration")

    const file = `${first!.id}-${first!.sizes[0]}.webp`
    expect(await readPhoto(file)).toBeInstanceOf(Buffer)
    expect(await readPhoto("../gallery.json")).toBeNull()
    expect(await readPhoto(`${first!.id}-9999.webp`)).toBeNull()
    await removePhoto(first!.id)
    expect(await readPhoto(file)).toBeNull()
    expect(await readdir(dir)).not.toContain(file)
  })
})

describe("gallery rules", () => {
  it("needs an event and a real date", () => {
    expect(detailsProblem(about)).toBeNull()
    expect(detailsProblem({ ...about, event: " " })).toMatch(/name/)
    expect(detailsProblem({ ...about, date: "2026-02-31" })).toMatch(/date/)
  })
  it("groups photos by event, newest first", () => {
    const photo = (id: string, event: string, date: string) => ({ ...about, id, event, date, width: 3, height: 2, sizes: [3] })
    const groups = byEvent([photo("a", "Old", "2025-01-01"), photo("b", "New", "2026-01-01"), photo("c", "old", "2025-01-01")])
    expect(groups.map((g) => g.photos.map((p) => p.id))).toEqual([["b"], ["a", "c"]])
  })
  it("accepts a preview key for an hour and nothing else", () => {
    const key = previewKey("gallery", 0)
    expect(validPreviewKey("gallery", key, 1000)).toBe(true)
    expect(validPreviewKey("gallery", key, 3600_001)).toBe(false)
    expect(validPreviewKey("gallery", key.replace(/^\d+/, "99999999999999"), 1000)).toBe(false)
    expect(validPreviewKey("gallery", null)).toBe(false)
    expect(validPreviewKey("ask", key, 1000)).toBe(false)
  })
})
