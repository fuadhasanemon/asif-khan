import { NextResponse, type NextRequest } from "next/server"

import publications from "@content/publications.json"

import { GALLERY_PATH } from "@/lib/gallery/model"
import { galleryIsPublic } from "@/lib/gallery/store"

/**
 * Real 404 status for unknown publication slugs, and for the Talks & Events
 * page while it is hidden or empty (so it looks like it was never there).
 *
 * With Cache Components, `dynamicParams = false` is unavailable and unknown
 * params render at request time behind a streamed shell, so `notFound()` can
 * only send a soft 404 (status 200 + noindex). This proxy runs only on
 * those pages and rewrites the missing ones to a path with no route, which Next
 * answers with the not-found page and status 404.
 * Known slugs pass straight through to the prerendered pages.
 */
const SLUGS = new Set(publications.map((p) => p.slug))

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === GALLERY_PATH) {
    return (await galleryIsPublic()) ? NextResponse.next() : NextResponse.rewrite(new URL("/_hidden-gallery", request.url))
  }
  const slug = request.nextUrl.pathname.split("/")[2] ?? ""
  if (SLUGS.has(decodeURIComponent(slug))) return NextResponse.next()
  return NextResponse.rewrite(new URL("/_unknown-publication", request.url))
}

export const config = {
  matcher: ["/publications/:slug", "/publications/:slug/bib", "/talks-and-events"],
}
