import "server-only"

import { safeEqual, sign } from "@/lib/admin/session"

/**
 * Lets the signed-in admin see photos while the gallery is hidden. The admin
 * cookie is sent only to /admin, where Nginx also limits requests too tightly
 * for a page of photos, so admin pages put this key, good for an hour, in the
 * photo addresses instead.
 */
const HOUR = 3600_000

export function previewKey(now = Date.now()): string {
  const until = String(now + HOUR)
  return `${until}.${sign(`gallery:${until}`)}`
}

export function validPreviewKey(key: string | null, now = Date.now()): boolean {
  const [until, sig] = (key ?? "").split(".")
  return !!until && !!sig && safeEqual(sig, sign(`gallery:${until}`)) && Number(until) > now
}
