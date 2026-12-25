import type { ChatFilter } from "@/lib/ask/db"
import { STAMPS, type Stamp } from "@/lib/ask/model"

/** Reads the chat filter from the page's address, which the page and the export share. */
export function filterFrom(q: Record<string, string | string[] | undefined>): ChatFilter {
  const one = (name: string) => (typeof q[name] === "string" ? q[name].trim() : "")
  const stamp = one("stamp")
  return {
    text: one("text").slice(0, 200) || undefined,
    stamp: Object.hasOwn(STAMPS, stamp) ? (stamp as Stamp) : undefined,
    sent: one("sent") === "1" || undefined,
  }
}
