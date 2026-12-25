import { createHash } from "node:crypto"

import { validPreviewKey } from "@/lib/admin/preview-key"
import { galleryIsPublic, readPhoto } from "@/lib/gallery/store"

const missing = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } })

/** A gallery photo: for everyone while the gallery is public, otherwise only with an admin preview key. */
export async function GET(req: Request, ctx: RouteContext<"/talks-and-events/photo/[file]">) {
  if (!(await galleryIsPublic()) && !validPreviewKey("gallery", new URL(req.url).searchParams.get("key"))) return missing()
  const bytes = await readPhoto((await ctx.params).file)
  if (!bytes) return missing()

  const headers = {
    // Browsers may keep the photo but must ask each time, so "Only me" works at once for past visitors too.
    "Cache-Control": "private, no-cache",
    ETag: `"${createHash("sha256").update(bytes).digest("base64url").slice(0, 22)}"`,
    // Keeps copies out of image search, where hiding the gallery couldn't reach them.
    "X-Robots-Tag": "noindex",
    "X-Content-Type-Options": "nosniff",
  }
  if (req.headers.get("if-none-match")?.includes(headers.ETag)) return new Response(null, { status: 304, headers })
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp" } })
}
