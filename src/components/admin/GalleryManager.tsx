"use client"

import Link from "next/link"
import { useOptimistic, useRef, useState, useTransition } from "react"

import { deletePhoto, saveDetails, showTo, uploadPhoto, type GalleryResult } from "@/app/admin/gallery/actions"
import { byEvent, GALLERY_PATH, GOOD_PHOTOS, MAX_PHOTOS, MAX_UPLOAD_BYTES, type Gallery, type Photo, type PhotoDetails } from "@/lib/gallery/model"

const LONGEST_SIDE = 2400

/**
 * Shrinks a photo in the browser, so large camera files upload quickly and fit
 * the server's limit. Falls back to the file itself when the browser can't open
 * it (the server then checks it).
 */
async function shrink(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" })
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
    return await new Promise<Blob>((done) => canvas.toBlob((b) => done(b ?? file), "image/jpeg", 0.92))
  } catch {
    return file
  }
}

/** A lost connection, or Nginx refusing the request, rejects the call instead of returning a result. */
const attempt = (work: Promise<GalleryResult>) => work.catch(() => "The server did not answer. Wait a minute and try again.")

const readDetails = (form: HTMLFormElement): PhotoDetails => {
  const data = new FormData(form)
  const get = (name: string) => String(data.get(name) ?? "")
  return { event: get("event"), date: get("date"), place: get("place"), caption: get("caption") }
}

export function GalleryManager({ gallery, previewKey }: { gallery: Gallery; previewKey: string }) {
  const { photos } = gallery
  return (
    <>
      <Visibility visibility={gallery.visibility} count={photos.length} />
      <Upload count={photos.length} />
      <section className="admin-card" aria-labelledby="gal-photos">
        <div className="admin-head">
          <h2 className="admin-h2" id="gal-photos">
            Photos
          </h2>
          {photos.length ? <Link href="/admin/gallery/preview">Preview the page</Link> : null}
        </div>
        {photos.length ? (
          <ul className="gal-list">
            {byEvent(photos)
              .flatMap((e) => e.photos)
              .map((p) => (
                <PhotoRow key={p.id} photo={p} previewKey={previewKey} />
              ))}
          </ul>
        ) : (
          <p className="admin-muted">No photos yet.</p>
        )}
      </section>
    </>
  )
}

function Visibility({ visibility: saved, count }: { visibility: Gallery["visibility"]; count: number }) {
  const [visibility, setVisibility] = useOptimistic(saved)
  const [error, setError] = useState<GalleryResult>(null)
  const [pending, start] = useTransition()
  const choose = (v: Gallery["visibility"]) => 
    start(async () => {
      setVisibility(v)
      setError(await attempt(showTo(v)))
    })
  const status = !count
    ? "The gallery is empty, so visitors can't see it whichever you choose."
    : visibility === "me"
      ? "Hidden. Visitors can't open the page or any photo."
      : "Public. The page is linked at the foot of every page."
  return (
    <fieldset className="admin-card gal-who" disabled={pending}>
      <legend className="sr">Who can see it</legend>
      <h2 className="admin-h2" aria-hidden="true">
        Who can see it
      </h2>
      <div className="gal-options">
        {(["me", "everyone"] as const).map((v) => (
          <label key={v} className="gal-option">
            <input type="radio" name="visibility" checked={visibility === v} onChange={() => choose(v)} />
            {v === "me" ? "Only me" : "Everyone"}
          </label>
        ))}
      </div>
      <p className="admin-muted" role="status">
        {pending ? "Saving…" : status}
      </p>
      {error ? (
        <p className="admin-error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

function DetailFields({ values, caption }: { values?: PhotoDetails; caption: boolean }) {
  return (
    <>
      <label className="admin-field">
        <span className="admin-label">Talk or event</span>
        <input name="event" className="admin-input" required maxLength={160} defaultValue={values?.event} />
      </label>
      <div className="gal-two">
        <label className="admin-field">
          <span className="admin-label">Date</span>
          <input name="date" type="date" className="admin-input" required defaultValue={values?.date} />
        </label>
        <label className="admin-field">
          <span className="admin-label">Place (optional)</span>
          <input name="place" className="admin-input" maxLength={120} defaultValue={values?.place} />
        </label>
      </div>
      {caption ? (
        <label className="admin-field">
          <span className="admin-label">Caption (optional)</span>
          <input name="caption" className="admin-input" maxLength={240} defaultValue={values?.caption} />
        </label>
      ) : null}
    </>
  )
}

function Upload({ count }: { count: number }) {
  const form = useRef<HTMLFormElement>(null)
  const [progress, setProgress] = useState("")
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const room = MAX_PHOTOS - count

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const about = readDetails(e.currentTarget)
    const files = new FormData(e.currentTarget).getAll("photos") as File[]
    if (files.length > room) {
      setErrors([`You chose ${files.length} photos, but there is room for ${room}.`])
      return
    }
    setBusy(true)
    setErrors([])
    const failed: string[] = []
    // One at a time: each stays under the server's upload limit, and one bad file doesn't stop the rest.
    for (const [i, file] of files.entries()) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`)
      const photo = await shrink(file)
      const data = new FormData()
      data.set("photo", photo, "photo")
      for (const [name, value] of Object.entries(about)) data.set(name, value)
      const problem = photo.size > MAX_UPLOAD_BYTES ? "This photo is larger than 9 MB." : await attempt(uploadPhoto(data))
      if (problem) failed.push(`${file.name}: ${problem}`)
    }
    const added = files.length - failed.length
    setProgress(added ? `${added} ${added === 1 ? "photo" : "photos"} added.` : "")
    setErrors(failed)
    setBusy(false)
    if (!failed.length) form.current?.reset()
  }

  return (
    <form ref={form} className="admin-card admin-fields" onSubmit={upload}>
      <div>
        <h2 className="admin-h2">Add photos</h2>
        <p className="admin-muted">
          {count} of {MAX_PHOTOS} used. {GOOD_PHOTOS} or fewer reads best. Photos are resized, and location data is removed.
        </p>
      </div>
      <DetailFields caption={false} />
      <label className="admin-field">
        <span className="admin-label">Photos from this event</span>
        <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required className="admin-file-input" />
      </label>
      <div className="admin-row">
        <button type="submit" className="btn btn-line" disabled={busy || room <= 0}>
          {busy ? "Uploading…" : "Upload"}
        </button>
        <span role="status">{progress}</span>
      </div>
      {errors.length ? (
        <ul className="admin-error gal-errors" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
    </form>
  )
}

function PhotoRow({ photo, previewKey }: { photo: Photo; previewKey: string }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, start] = useTransition()

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const about = readDetails(e.currentTarget)
    start(async () => {
      const problem = await attempt(saveDetails(photo.id, about))
      setNote(problem ? { ok: false, text: problem } : { ok: true, text: "Saved." })
    })
  }
  function remove() {
    if (!confirming) return setConfirming(true)
    start(async () => {
      const problem = await attempt(deletePhoto(photo.id))
      if (problem) setNote({ ok: false, text: problem })
    })
  }

  return (
    <li className="gal-item">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${GALLERY_PATH}/photo/${photo.id}-${photo.sizes[0]}.webp?key=${previewKey}`} width={photo.width} height={photo.height} alt={photo.caption || photo.event} loading="lazy" />
      <form className="admin-fields" onSubmit={save}>
        <DetailFields values={photo} caption />
        <div className="admin-row">
          <button type="submit" className="admin-tool" disabled={pending}>
            Save
          </button>
          <button type="button" className={`admin-tool${confirming ? " is-danger" : ""}`} onClick={remove} onBlur={() => setConfirming(false)} disabled={pending}>
            {confirming ? "Confirm remove" : "Remove"}
          </button>
          {note ? (
            <span className={note.ok ? "admin-ok" : "admin-error"} role="status">
              {note.text}
            </span>
          ) : null}
        </div>
      </form>
    </li>
  )
}
