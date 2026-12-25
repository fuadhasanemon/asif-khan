import { ASK_PATH } from "@/lib/ask/model"
import { publicationBySlug } from "@/lib/content"
import { GALLERY_PATH } from "@/lib/gallery/model"
import { recordVisit } from "@/lib/stats/visits"

const PAGES = new Set(["/", "/publications", "/cv", "/cv/request", "/traffic", GALLERY_PATH, ASK_PATH])
const isPage = (path: string) => PAGES.has(path) || (path.startsWith("/publications/") && publicationBySlug.has(path.slice(14)))

/** Counts one page view, sent by VisitCounter. Always answers 204: it has nothing to tell the visitor. */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } })
  const site = req.headers.get("sec-fetch-site")
  if ((site && site !== "same-origin") || Number(req.headers.get("content-length") ?? Infinity) > 1024) return done
  try {
    const body = (await req.json()) as { path?: unknown; from?: unknown }
    if (typeof body.path !== "string" || !isPage(body.path)) return done
    const from = typeof body.from === "string" && /^[a-z0-9.-]{1,100}$/.test(body.from) ? body.from : undefined
    // X-Real-IP is set by Nginx from the connection itself (deploy/nginx/nextjs-proxy.conf).
    await recordVisit({ ip: req.headers.get("x-real-ip") ?? "", agent: req.headers.get("user-agent") ?? "", path: body.path, from })
  } catch (e) {
    if (!(e instanceof SyntaxError)) console.error("Visit not recorded:", (e as Error).message)
  }
  return done
}
