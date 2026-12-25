"use server"

import { revalidatePath } from "next/cache"

import { isSignedIn } from "@/lib/admin/session"
import { detailsProblem, MAX_PHOTOS, MAX_UPLOAD_BYTES, type Gallery, type PhotoDetails } from "@/lib/gallery/model"
import { renderPhoto } from "@/lib/gallery/render"
import { addPhoto, editPhoto, galleryDir, removePhoto, setVisibility } from "@/lib/gallery/store"

/** What went wrong, or null when it worked. */
export type GalleryResult = string | null

async function apply(work: () => Promise<GalleryResult>): Promise<GalleryResult> {
  if (!(await isSignedIn())) return "Your session ended. Sign in again."
  if (!galleryDir()) return "Photo storage is not set up on this server (GALLERY_DIR)."
  try {
    const problem = await work()
    if (problem) return problem
  } catch (e) {
    console.error("Gallery change failed:", e)
    return "The server could not save that. Try again."
  }
  revalidatePath("/admin/gallery")
  return null
}

const text = (v: unknown) => (typeof v === "string" ? v : "")
const details = (d: PhotoDetails): PhotoDetails => ({ event: text(d.event), date: text(d.date), place: text(d.place), caption: text(d.caption) })

export async function uploadPhoto(form: FormData): Promise<GalleryResult> {
  return apply(async () => {
    const file = form.get("photo")
    if (!(file instanceof File) || !file.size) return "Choose a photo first."
    if (file.size > MAX_UPLOAD_BYTES) return "This photo is larger than 9 MB."
    const about = details(Object.fromEntries(form) as unknown as PhotoDetails)
    const problem = detailsProblem(about)
    if (problem) return problem
    const image = await renderPhoto(Buffer.from(await file.arrayBuffer()))
    if (!image) return "This file could not be read as a photo. Use a JPEG or PNG."
    return (await addPhoto(image, about)) ? null : `The gallery is full (${MAX_PHOTOS} photos). Remove one first.`
  })
}

export async function saveDetails(id: string, d: PhotoDetails): Promise<GalleryResult> {
  return apply(async () => {
    const about = details(d)
    const problem = detailsProblem(about)
    if (problem) return problem
    await editPhoto(text(id), about)
    return null
  })
}

export async function deletePhoto(id: string): Promise<GalleryResult> {
  return apply(async () => {
    await removePhoto(text(id))
    return null
  })
}

export async function showTo(visibility: Gallery["visibility"]): Promise<GalleryResult> {
  return apply(async () => {
    // Anything unexpected hides the gallery.
    await setVisibility(visibility === "everyone" ? "everyone" : "me")
    return null
  })
}
