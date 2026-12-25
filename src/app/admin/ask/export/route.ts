import { isSignedIn } from "@/lib/admin/session"
import { findChats } from "@/lib/ask/db"

import { filterFrom } from "../filter"

/** The chats that match the filter, as a JSON file. */
export async function GET(req: Request) {
  if (!(await isSignedIn())) return new Response("Sign in at /admin first.", { status: 401 })
  const chats = findChats(filterFrom(Object.fromEntries(new URL(req.url).searchParams)), 100_000).map((c) => ({
    ...c,
    started: new Date(c.started).toISOString(),
    turns: c.turns.map((t) => ({ ...t, at: new Date(t.at).toISOString() })),
  }))
  return new Response(JSON.stringify(chats, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="ask-the-record-chats-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  })
}
