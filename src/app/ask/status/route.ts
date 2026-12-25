import { connection } from "next/server"

import { json } from "@/lib/ask/request"
import { askIsPublic, readSettings } from "@/lib/ask/settings"

/** Tells AskButton whether there is an assistant to link to, and its name. */
export async function GET() {
  await connection()
  const open = await askIsPublic()
  return json({ public: open, ...(open ? { name: (await readSettings()).name } : {}) })
}
