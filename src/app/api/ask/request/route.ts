import { saveRequest } from "@/lib/ask/db"
import { take } from "@/lib/ask/limits"
import { REQUEST_LIMITS, REQUESTS, type RequestKind } from "@/lib/ask/model"
import { admit, json, readBody } from "@/lib/ask/request"

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/

/** A meeting, a collaboration or a message for Asif. It goes to /admin/ask and nowhere else. */
export async function POST(req: Request) {
  if (!(await admit(req))) return json({ error: "Not found" }, 404)
  const body = await readBody(req)
  const kind = body?.kind
  if (!body || typeof kind !== "string" || !Object.hasOwn(REQUESTS, kind)) return json({ error: "The form could not be read. Please try again." }, 400)
  const field = (name: keyof typeof REQUEST_LIMITS) => (typeof body[name] === "string" ? body[name].trim().slice(0, REQUEST_LIMITS[name]) : "")
  const line = (name: keyof typeof REQUEST_LIMITS) => field(name).replace(/\s+/g, " ")
  const request = { kind: kind as RequestKind, name: line("name"), email: line("email"), subject: line("subject"), times: kind === "meeting" ? field("times") : "", details: field("details") }
  if (!request.name) return json({ error: "Please give your name." }, 400)
  if (!EMAIL.test(request.email)) return json({ error: "Please give an email address Asif can reply to." }, 400)
  if (!request.subject) return json({ error: "Please say what it is about." }, 400)
  if (kind === "meeting" && !request.times) return json({ error: "Please give one or more times that suit you." }, 400)
  // A field people never see. Only a program fills it in, and it is told nothing.
  if (body.website) return json({ saved: true })

  const giveBack = take("request", req.headers.get("x-real-ip") ?? "unknown")
  if (!giveBack) return json({ error: "That is the most requests one visitor can send in a day. Please come back tomorrow." }, 429)
  try {
    saveRequest(request)
    return json({ saved: true })
  } catch (e) {
    console.error("Request not saved:", (e as Error).message)
    giveBack()
    return json({ error: "Your request could not be saved. Please try again." }, 500)
  }
}
