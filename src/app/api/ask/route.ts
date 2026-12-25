import { unavailable, type Answer } from "@/lib/ask/answer"
import { chatExists, deleteChat, newChatId, pastTurns, saveTurn } from "@/lib/ask/db"
import { MAX_TURNS } from "@/lib/ask/engine"
import { DAILY_QUESTIONS, take } from "@/lib/ask/limits"
import { MAX_QUESTION } from "@/lib/ask/model"
import { redact } from "@/lib/ask/redact"
import { answerQuestion } from "@/lib/ask/reply"
import { admit, describePage, json, readBody } from "@/lib/ask/request"
import { readSettings } from "@/lib/ask/settings"
import { assembleLibrary, readWritten } from "@/lib/ask/store"

const CHAT_ID = /^[\w-]{24}$/

const closed = () => json({ answer: unavailable(), closed: true })

/** One question. The answer is held until it is complete and checked, then sent whole. */
export async function POST(req: Request) {
  const visitor = await admit(req)
  if (!visitor) return json({ error: "Not found" }, 404)
  const body = await readBody(req)
  const asked = typeof body?.question === "string" ? body.question.trim() : ""
  if (!body || !asked) return json({ error: "Write a question first." }, 400)
  if (asked.length > MAX_QUESTION) return json({ error: `Please keep the question under ${MAX_QUESTION} characters.` }, 400)

  // X-Real-IP is set by Nginx from the connection itself (deploy/nginx/nextjs-proxy.conf).
  const ip = req.headers.get("x-real-ip") ?? "unknown"
  if (!visitor.preview && !take("message", ip)) return json({ error: "That was a lot of messages for one day. Please come back tomorrow." }, 429)
  let giveBack: (() => void) | null = () => {}

  try {
    // Contact details are gone before the question is saved or sent anywhere.
    const question = redact(asked)
    const chat = typeof body.chat === "string" && CHAT_ID.test(body.chat) && chatExists(body.chat) ? body.chat : newChatId()
    const page = describePage(body.from)
    const written = await readWritten()
    // Ready answers cost nothing, so only a question for the AI counts toward the daily limit.
    const outcome = await answerQuestion(
      { question, past: pastTurns(chat, MAX_TURNS - 1), page, written, library: assembleLibrary(written), settings: await readSettings() },
      () => visitor.preview || (giveBack = take("question", ip)) !== null,
    )
    if (!outcome)
      return json({ error: `That was your ${DAILY_QUESTIONS}th question for the AI today, which is the daily limit. You can still leave Asif a message, or come back tomorrow.` }, 429)
    if (!outcome.ok) {
      console.error("Assistant could not answer:", outcome.reason)
      giveBack?.()
    }
    const answer: Answer = outcome.ok ? outcome.answer : unavailable()
    const turn = saveTurn({ chat, page, preview: visitor.preview, question, answer, answered: outcome.ok })
    return json({ chat, turn, answer, closed: !outcome.ok })
  } catch (e) {
    console.error("Assistant failed:", (e as Error).message)
    giveBack?.()
    return closed()
  }
}

/** "Delete this chat". The id is long and random, so knowing it is proof enough. */
export async function DELETE(req: Request) {
  if (!(await admit(req))) return json({ error: "Not found" }, 404)
  const body = await readBody(req)
  if (typeof body?.chat !== "string" || !CHAT_ID.test(body.chat)) return json({ error: "Not found" }, 404)
  try {
    deleteChat(body.chat)
    return json({ deleted: true })
  } catch (e) {
    console.error("Chat not deleted:", (e as Error).message)
    return json({ error: "The chat could not be deleted. Please try again." }, 500)
  }
}
