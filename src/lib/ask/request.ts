import "server-only"

import { validPreviewKey } from "@/lib/admin/preview-key"
import { absoluteUrl, publicationBySlug } from "@/lib/content"

import { askIsPublic } from "./settings"

export const PREVIEW_HEADER = "x-ask-preview"

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } })

/** Who may use the assistant: everyone once it is public, else only a holder of an admin preview key. */
export async function admit(req: Request): Promise<{ preview: boolean } | null> {
  const site = req.headers.get("sec-fetch-site")
  if (site && site !== "same-origin") return null
  const key = req.headers.get(PREVIEW_HEADER)
  if (key && validPreviewKey("ask", key)) return { preview: true }
  return (await askIsPublic()) ? { preview: false } : null
}

/** The request's JSON object, or null when it is too large or not an object. */
export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? Infinity) > 8192) return null
  try {
    const body: unknown = await req.json()
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Describes the page a visitor came from. The path is only looked up, never
 * passed on, so it can't carry a message to the assistant.
 */
export function describePage(path: unknown): string | null {
  if (typeof path !== "string") return null
  if (path === "/") return `the home page (${absoluteUrl("/")})`
  if (path === "/publications") return `the list of publications (${absoluteUrl(path)})`
  const p = path.startsWith("/publications/") ? publicationBySlug.get(path.slice(14)) : undefined
  return p ? `“${p.title}” (${absoluteUrl(p.href)})` : null
}
