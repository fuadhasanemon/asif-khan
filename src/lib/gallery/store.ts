import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { isAbsolute, join } from "node:path"

import { cleanDetails, MAX_PHOTOS, type Gallery, type Photo, type PhotoDetails } from "./model"

/**
 * Photos of the Talks & Events page. They live in a private folder outside the
 * releases (GALLERY_DIR), never in the repository: that is public, so a photo
 * committed there could still be opened after the gallery is hidden.
 */
export function galleryDir(): string | null {
  const dir = process.env.GALLERY_DIR
  if (dir && isAbsolute(dir)) return dir
  return process.env.NODE_ENV === "development" ? join(process.cwd(), ".local-data", "gallery") : null
}

const EMPTY: Gallery = { visibility: "me", photos: [] }
const path = (dir: string, name: string) => join(/* turbopackIgnore: true */ dir, name)

export async function readGallery(): Promise<Gallery> {
  const dir = galleryDir()
  if (!dir) return EMPTY
  try {
    return JSON.parse(await readFile(path(dir, "gallery.json"), "utf8")) as Gallery
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return EMPTY
    throw e
  }
}

/** Public only when it is switched to "Everyone" and has a photo. Anything unreadable counts as hidden. */
export async function galleryIsPublic(): Promise<boolean> {
  try {
    const g = await readGallery()
    return g.visibility === "everyone" && g.photos.length > 0
  } catch (e) {
    console.error("Gallery not readable, so it stays hidden:", (e as Error).message)
    return false
  }
}

/** One change at a time, so two uploads can't overwrite each other's entry. */
let queue: Promise<unknown> = Promise.resolve()
function change<T>(edit: (dir: string, g: Gallery) => Promise<T>): Promise<T> {
  const next = queue.then(async () => {
    const dir = galleryDir()
    if (!dir) throw new Error("GALLERY_DIR is not set.")
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const gallery = structuredClone(await readGallery())
    const result = await edit(dir, gallery)
    const tmp = path(dir, `${randomUUID()}.tmp`)
    await writeFile(tmp, JSON.stringify(gallery, null, 2), { mode: 0o600 })
    await rename(tmp, path(dir, "gallery.json"))
    return result
  })
  queue = next.catch(() => {})
  return next
}

export const setVisibility = (visibility: Gallery["visibility"]) =>
  change(async (_dir, g) => {
    g.visibility = visibility
  })

type Rendered = { width: number; height: number; files: { width: number; bytes: Buffer }[] }

/** Returns false when the gallery is full. */
export const addPhoto = (image: Rendered, details: PhotoDetails) =>
  change(async (dir, g) => {
    if (g.photos.length >= MAX_PHOTOS) return false
    const photo: Photo = { id: randomUUID(), ...cleanDetails(details), width: image.width, height: image.height, sizes: image.files.map((f) => f.width) }
    for (const f of image.files) await writeFile(path(dir, `${photo.id}-${f.width}.webp`), f.bytes, { mode: 0o600 })
    g.photos.push(photo)
    return true
  })

export const editPhoto = (id: string, details: PhotoDetails) =>
  change(async (_dir, g) => {
    const photo = g.photos.find((p) => p.id === id)
    if (photo) Object.assign(photo, cleanDetails(details))
  })

export const removePhoto = (id: string) =>
  change(async (dir, g) => {
    const photo = g.photos.find((p) => p.id === id)
    if (!photo) return
    g.photos = g.photos.filter((p) => p !== photo)
    for (const w of photo.sizes) await rm(path(dir, `${photo.id}-${w}.webp`), { force: true })
  })

/** A photo file by its public name, or null when the gallery doesn't list it. */
export async function readPhoto(file: string): Promise<Buffer | null> {
  const dir = galleryDir()
  const [, id, width] = /^([0-9a-f-]{36})-(\d+)\.webp$/.exec(file) ?? []
  if (!dir || !id) return null
  const photo = (await readGallery()).photos.find((p) => p.id === id)
  if (!photo?.sizes.includes(Number(width))) return null
  return readFile(path(dir, `${photo.id}-${Number(width)}.webp`)).catch(() => null)
}
