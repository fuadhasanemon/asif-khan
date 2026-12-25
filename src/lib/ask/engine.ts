import "server-only"
import Anthropic from "@anthropic-ai/sdk"

import { site } from "@/lib/content"

import { composeAnswer, lacksSources, type Answer } from "./answer"
import type { PastTurn } from "./db"
import { costOf, reserveSpend } from "./limits"
import { libraryTokens, type LibraryEntry } from "./model"
import { alwaysSent, matchingNotes } from "./pick"
import { systemPrompt } from "./prompt"

/** This question and the five before it. */
export const MAX_TURNS = 6
/** Thinking counts toward this, so it is well above the length of an answer. */
const MAX_TOKENS = 3000
/** For both tries together: Nginx gives up after 60 seconds. */
const TIMEOUT_MS = 50_000
const CITE_AGAIN = "Cite the entry behind each factual claim. If no entry supports an answer, say so in one or two sentences."

export const askModel = () => process.env.ASK_MODEL?.trim() || "claude-haiku-5-5"
export const hasApiKey = () => !!process.env.ANTHROPIC_API_KEY?.trim()

export type Question = { question: string; past: PastTurn[]; page: string | null; library: LibraryEntry[]; name: string; now?: Date }

/**
 * What is sent with every question comes first and never varies, so it is read
 * from the prompt cache. The matching reading notes, the date, the page and the
 * question follow it. A citation gives a position in `sent`.
 */
export function buildRequest({ question, past, page, library, name, now = new Date() }: Question): { request: Anthropic.MessageCreateParamsNonStreaming; sent: LibraryEntry[] } {
  const always = alwaysSent(library)
  const turns = past.slice(-(MAX_TURNS - 1))
  const sent = [...always, ...matchingNotes(library, question, turns.map((t) => t.question))]
  const entries = sent.map(
    (e, i): Anthropic.SearchResultBlockParam => ({
      type: "search_result",
      source: e.source,
      title: e.title,
      content: e.paragraphs.map((text) => ({ type: "text", text })),
      citations: { enabled: true },
      ...(i === always.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
    }),
  )
  const today = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Chicago" })
  const context = `Today's date: ${today}. ${page ? `The visitor came from this page: ${page}.` : "The visitor did not come from a particular page."} The visitor's question follows.`
  const messages: Anthropic.MessageParam[] = turns.flatMap((t): Anthropic.MessageParam[] => [
    { role: "user", content: [{ type: "text", text: t.question }] },
    { role: "assistant", content: t.answer },
  ])
  messages.push({ role: "user", content: [{ type: "text", text: context }, { type: "text", text: question }] })
  const first = messages[0]!
  first.content = [...entries, ...(first.content as Anthropic.TextBlockParam[])]
  return {
    sent,
    request: {
      model: askModel(),
      max_tokens: MAX_TOKENS,
      system: systemPrompt(name),
      output_config: { effort: "medium" },
      messages,
    },
  }
}

/** The same question with a reminder after it. Everything before the question stays the same, so the cache still holds. */
function withReminder(request: Anthropic.MessageCreateParamsNonStreaming): Anthropic.MessageCreateParamsNonStreaming {
  const content = request.messages.at(-1)!.content as Anthropic.ContentBlockParam[]
  return { ...request, messages: [...request.messages.slice(0, -1), { role: "user", content: [...content, { type: "text", text: CITE_AGAIN }] }] }
}

export type Outcome = { ok: true; answer: Answer; usd: number } | { ok: false; reason: string; usd: number }

/** Asks Claude, once more if a reply comes without sources, and checks what comes back. Never throws: any failure comes back as a reason for the log. */
export async function askClaude(q: Question): Promise<Outcome> {
  if (!hasApiKey()) return { ok: false, reason: "no API key", usd: 0 }
  const { request, sent } = buildRequest(q)
  const oneTry = costOf(request.model, {
    input_tokens: 4000,
    cache_creation_input_tokens: libraryTokens(sent),
    output_tokens: MAX_TOKENS,
  })
  const settle = reserveSpend(oneTry * 2)
  if (!settle) return { ok: false, reason: "monthly spending cap reached", usd: 0 }
  let usd = 0
  try {
    const client = new Anthropic({ maxRetries: 1, timeout: TIMEOUT_MS })
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const ask = async (r: typeof request) => {
      const reply = await client.messages.create(r, { signal })
      usd += costOf(r.model, reply.usage)
      return { stop: reply.stop_reason, blocks: reply.content.filter((b) => b.type === "text") }
    }
    let reply = await ask(request)
    // Now and then a sound reply comes back without its citations. One more try usually brings them.
    if (reply.stop === "end_turn" && lacksSources(reply.blocks)) reply = await ask(withReminder(request))
    if (reply.stop !== "end_turn") return { ok: false, reason: `stopped early: ${reply.stop}`, usd }
    const answer = composeAnswer(reply.blocks, sent, site.domain)
    return answer ? { ok: true, answer, usd } : { ok: false, reason: "empty reply", usd }
  } catch (e) {
    // A request that was cut off may still be billed, and its size is unknown: count the most it can cost.
    if (e instanceof Anthropic.APIUserAbortError || e instanceof Anthropic.APIConnectionError) usd += oneTry
    return { ok: false, reason: e instanceof Anthropic.APIError ? `API error ${e.status ?? ""} ${e.type ?? "no connection"}` : (e as Error).message, usd }
  } finally {
    settle(usd)
  }
}
