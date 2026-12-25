import { NextResponse, type NextRequest } from "next/server"

import publications from "@content/publications.json"

import { validPreviewKey } from "@/lib/admin/preview-key"
import { ASK_PATH } from "@/lib/ask/model"
import { askIsPublic } from "@/lib/ask/settings"
import { GALLERY_PATH } from "@/lib/gallery/model"
import { galleryIsPublic } from "@/lib/gallery/store"

/**
 * Real 404 status for unknown publication slugs, and for the Talks & Events
 * and AI assistant pages while they are hidden (so they look like they were never there).
 *
 * With Cache Components, `dynamicParams = false` is unavailable and unknown
 * params render at request time behind a streamed shell, so `notFound()` can
 * only send a soft 404 (status 200 + noindex). This proxy runs only on
 * those pages and rewrites the missing ones to a path with no route, which Next
 * answers with the not-found page and status 404.
 * Known slugs pass straight through to the prerendered pages.
 */
const SLUGS = new Set(publications.map((p) => p.slug))

/**
 * Behind Nginx the request URL says https, but this server itself speaks http.
 * A rewrite to https counts as another website, and fetching it fails (500).
 */
function notFoundPage(request: NextRequest) {
  const url = new URL("/_not-here", request.url)
  url.protocol = "http:"
  return NextResponse.rewrite(url)
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === GALLERY_PATH) {
    return (await galleryIsPublic()) ? NextResponse.next() : notFoundPage(request)
  }
  if (request.nextUrl.pathname === ASK_PATH) {
    const open = validPreviewKey("ask", request.nextUrl.searchParams.get("preview")) || (await askIsPublic())
    return open ? NextResponse.next() : notFoundPage(request)
  }
  const slug = request.nextUrl.pathname.split("/")[2] ?? ""
  if (SLUGS.has(decodeURIComponent(slug))) return NextResponse.next()
  return notFoundPage(request)
}

export const config = {
  matcher: ["/publications/:slug", "/publications/:slug/bib", "/talks-and-events", "/ask"],
}
