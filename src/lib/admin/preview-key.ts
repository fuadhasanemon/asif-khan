import "server-only"

import { safeEqual, sign } from "@/lib/admin/session"

/**
 * Lets the signed-in admin see something while it is hidden from visitors. The
 * admin cookie is sent only to /admin (where Nginx also limits requests too
 * tightly for a page of photos), so admin pages put this key, good for an hour,
 * in the addresses instead. A key opens only the thing it was made for.
 */
type Scope = "gallery" | "ask" | "texts"
const HOUR = 3600_000

export function previewKey(scope: Scope, now = Date.now()): string {
  const until = String(now + HOUR)
  return `${until}.${sign(`${scope}:${until}`)}`
}

export function validPreviewKey(scope: Scope, key: string | null, now = Date.now()): boolean {
  const [until, sig] = (key ?? "").split(".")
  return !!until && !!sig && safeEqual(sig, sign(`${scope}:${until}`)) && Number(until) > now
}
