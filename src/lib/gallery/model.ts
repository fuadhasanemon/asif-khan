/** Shapes and small rules of the Talks & Events gallery, shared by server and browser. */
export const GALLERY_PATH = "/talks-and-events"
export const GALLERY_TITLE = "Talks & Events"

/** The hard limit, and what keeps the page quick and selective. */
export const MAX_PHOTOS = 24
export const GOOD_PHOTOS = 12

/** Stored widths in pixels: phones get the small ones, large screens the big one. */
export const WIDTHS = [640, 1080, 1600]

/** Nginx refuses anything over 10 MB; the rest is room for the form around the file. */
export const MAX_UPLOAD_BYTES = 9 * 1024 * 1024

export type PhotoDetails = { event: string; date: string; place: string; caption: string }
export type Photo = PhotoDetails & { id: string; width: number; height: number; sizes: number[] }
export type Gallery = { visibility: "me" | "everyone"; photos: Photo[] }

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)

export function detailsProblem(d: PhotoDetails): string | null {
  if (!d.event.trim()) return "Give the name of the talk or event."
  if (!isDate(d.date)) return "Give the date of the talk or event."
  return null
}

const tidy = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max)
export const cleanDetails = (d: PhotoDetails): PhotoDetails => ({ event: tidy(d.event, 160), date: d.date, place: tidy(d.place, 120), caption: tidy(d.caption, 240) })

export type EventGroup = { key: string; event: string; date: string; place: string; photos: Photo[] }

/** Photos of the same event and day together, newest event first. */
export function byEvent(photos: Photo[]): EventGroup[] {
  const groups = new Map<string, EventGroup>()
  for (const p of photos) {
    const key = `${p.date} ${p.event.toLowerCase()}`
    const group = groups.get(key) ?? { key, event: p.event, date: p.date, place: p.place, photos: [] }
    group.place ||= p.place
    group.photos.push(p)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date))
}
