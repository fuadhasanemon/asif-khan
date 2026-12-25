import { after } from "next/server"

import { saveRequest } from "@/lib/ask/db"
import { take } from "@/lib/ask/limits"
import { REQUEST_LIMITS, REQUESTS, type RequestKind } from "@/lib/ask/model"
import { emailAsif } from "@/lib/ask/notify"
import { admit, json, readBody } from "@/lib/ask/request"

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/

/** A meeting, a collaboration, a message or a question for Asif. It goes to /admin/ask, with a copy by email, and never to the AI. */
export async function POST(req: Request) {
  if (!(await admit(req))) return json({ error: "Not found" }, 404)
  const body = await readBody(req)
  const kind = body?.kind
  if (!body || typeof kind !== "string" || !Object.hasOwn(REQUESTS, kind)) return json({ error: "The form could not be read. Please try again." }, 400)
  const field = (name: keyof typeof REQUEST_LIMITS) => (typeof body[name] === "string" ? body[name].trim().slice(0, REQUEST_LIMITS[name]) : "")
  const line = (name: keyof typeof REQUEST_LIMITS) => field(name).replace(/\s+/g, " ")
  const request = { kind: kind as RequestKind, name: line("name"), email: line("email"), subject: line("subject"), times: kind === "meeting" ? field("times") : "", details: field("details") }
  const direct = kind === "direct"
  if (direct && !request.details) return json({ error: "Write your question first." }, 400)
  // A question may come without a name or a way to reply. An address that is given has to work.
  if (direct && request.email.includes("@") && !EMAIL.test(request.email)) return json({ error: "Please check your email address." }, 400)
  if (!direct && !request.name) return json({ error: "Please give your name." }, 400)
  if (!direct && !EMAIL.test(request.email)) return json({ error: "Please give an email address Asif can reply to." }, 400)
  if (!direct && !request.subject) return json({ error: "Please say what it is about." }, 400)
  if (kind === "meeting" && !request.times) return json({ error: "Please give one or more times that suit you." }, 400)
  // A field people never see. Only a program fills it in, and it is told nothing.
  if (body.website) return json({ saved: true })

  const giveBack = take("request", req.headers.get("x-real-ip") ?? "unknown")
  if (!giveBack) return json({ error: "That is the most requests one visitor can send in a day. Please come back tomorrow." }, 429)
  try {
    saveRequest(request)
    after(() => emailAsif(request))
    return json({ saved: true })
  } catch (e) {
    console.error("Request not saved:", (e as Error).message)
    giveBack()
    return json({ error: "Your request could not be saved. Please try again." }, 500)
  }
}
