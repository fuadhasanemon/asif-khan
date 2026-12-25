import { sendToAsif } from "@/lib/ask/db"
import { admit, json, readBody } from "@/lib/ask/request"

/** "Send this question to Asif": marks the saved question, which puts it on the list at /admin/ask. */
export async function POST(req: Request) {
  if (!(await admit(req))) return json({ error: "Not found" }, 404)
  const body = await readBody(req)
  if (typeof body?.chat !== "string" || typeof body.turn !== "number" || !Number.isSafeInteger(body.turn)) return json({ error: "Not found" }, 404)
  try {
    return sendToAsif(body.chat, body.turn) ? json({ sent: true }) : json({ error: "Not found" }, 404)
  } catch (e) {
    console.error("Question not sent:", (e as Error).message)
    return json({ error: "The question could not be sent. Please try again." }, 500)
  }
}
