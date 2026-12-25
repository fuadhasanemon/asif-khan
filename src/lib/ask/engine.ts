import "server-only"
import Anthropic from "@anthropic-ai/sdk"

import { absoluteUrl, site } from "@/lib/content"

import { composeAnswer, faultIn, type Answer, type Fault } from "./answer"
import type { PastTurn } from "./db"
import { costOf, reserveSpend } from "./limits"
import { libraryTokens, sentTitle, type LibraryEntry } from "./model"
import { alwaysSent, matchingNotes } from "./pick"
import { GENERAL_MARK, systemPrompt } from "./prompt"
import { readSearches, SEARCH_MAX_TOKENS, SEARCH_MODEL, searchRequest } from "./searches"
import { findPassages, hasTexts, MAX_PASSAGES, textLabels } from "./texts"

/** This question and the five before it. */
export const MAX_TURNS = 6
/** Thinking counts toward this, and Bengali takes several times the tokens of English, so it is well above the length of an answer. */
const MAX_TOKENS = 6000
/** For the search and both tries together: Nginx gives up after 60 seconds. */
const TIMEOUT_MS = 50_000
const SEARCH_TIMEOUT_MS = 8_000
/** Tokens the passages of one question can take, on the high side. */
const PASSAGE_ROOM = MAX_PASSAGES * 650
/** Said when a reply falls short and the question is asked once more. */
const reminder = (fault: Fault) =>
  fault.kind === "sources"
    ? `Cite the entry behind each factual claim. If no entry supports an answer, say so in one or two sentences. If the answer is general knowledge, begin it with ${GENERAL_MARK}.`
    : `Answer in your own words. An earlier try repeated a source word for word: "${fault.run}". Reword that and every sentence like it, quote ten words at most, and cite as before.`

/** The model chosen at /admin/ask comes first, then the server's setting. */
export const askModel = (chosen?: string | null) => chosen || process.env.ASK_MODEL?.trim() || "claude-haiku-5-5"
export const hasApiKey = () => !!process.env.ANTHROPIC_API_KEY?.trim()

export type Question = { question: string; past: PastTurn[]; page: string | null; library: LibraryEntry[]; name: string; model?: string | null; now?: Date }
/** What the full texts add: the searches made for this question, the passages they found, and the names of all works. */
export type Texts = { searches: string[]; passages: LibraryEntry[]; labels: string[] }

/**
 * What is sent with every question comes first and never varies, so it is read
 * from the prompt cache. The matching notes and passages, the date, the page and
 * the question follow it. A citation gives a position in `sent`.
 */
export function buildRequest({ question, past, page, library, name, model, now = new Date() }: Question, texts: Texts = { searches: [], passages: [], labels: [] }): { request: Anthropic.MessageCreateParamsNonStreaming; sent: LibraryEntry[] } {
  const always = alwaysSent(library, texts.labels)
  const turns = past.slice(-(MAX_TURNS - 1))
  const sent = [...always, ...matchingNotes(library, [question, ...texts.searches].join(" "), turns.map((t) => t.question)), ...texts.passages]
  const entries = sent.map(
    (e, i): Anthropic.SearchResultBlockParam => ({
      type: "search_result",
      source: e.source,
      title: sentTitle(e),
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
      model: askModel(model),
      max_tokens: MAX_TOKENS,
      system: systemPrompt(name),
      output_config: { effort: "medium" },
      messages,
    },
  }
}

/** The same question with a reminder after it. Everything before the question stays the same, so the cache still holds. */
function withReminder(request: Anthropic.MessageCreateParamsNonStreaming, text: string): Anthropic.MessageCreateParamsNonStreaming {
  const content = request.messages.at(-1)!.content as Anthropic.ContentBlockParam[]
  return { ...request, messages: [...request.messages.slice(0, -1), { role: "user", content: [...content, { type: "text", text }] }] }
}

export type Outcome = { ok: true; answer: Answer; usd: number } | { ok: false; reason: string; usd: number }

/** Finds passages, asks Claude, once more if the reply can't be shown, and checks what comes back. Never throws: any failure comes back as a reason for the log. */
export async function askClaude(q: Question): Promise<Outcome> {
  if (!hasApiKey()) return { ok: false, reason: "no API key", usd: 0 }
  // The passages are not known yet, so room is set aside for the most there can be.
  const texts: Texts = { searches: [], passages: [], labels: hasTexts() ? textLabels() : [] }
  const first = buildRequest(q, texts)
  const oneTry = costOf(first.request.model, {
    input_tokens: 4000 + (texts.labels.length ? PASSAGE_ROOM : 0),
    cache_creation_input_tokens: libraryTokens(first.sent),
    output_tokens: MAX_TOKENS,
  })
  const oneSearch = texts.labels.length ? costOf(SEARCH_MODEL, { input_tokens: 3000, output_tokens: SEARCH_MAX_TOKENS }) : 0
  const settle = reserveSpend(oneTry * 2 + oneSearch)
  if (!settle) return { ok: false, reason: "monthly spending cap reached", usd: 0 }
  let usd = 0
  try {
    const client = new Anthropic({ maxRetries: 1, timeout: TIMEOUT_MS })
    const signal = AbortSignal.timeout(TIMEOUT_MS)

    /** Without searches from the model, the visitor's own words do. */
    const searches = async (): Promise<string[]> => {
      try {
        const reply = await client.messages.create(searchRequest(q.question, q.past), { signal: AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)]) })
        usd += costOf(SEARCH_MODEL, reply.usage)
        return readSearches(reply.content.map((b) => (b.type === "text" ? b.text : "")).join("")) ?? [q.question]
      } catch (e) {
        usd += oneSearch
        console.error("Search words not written, so the question itself is searched:", (e as Error).message)
        return [q.question]
      }
    }
    if (texts.labels.length) {
      texts.searches = await searches()
      texts.passages = findPassages(texts.searches, absoluteUrl)
    }
    const { request, sent } = texts.searches.length ? buildRequest(q, texts) : first

    const ask = async (r: typeof request) => {
      const reply = await client.messages.create(r, { signal })
      usd += costOf(r.model, reply.usage)
      return { stop: reply.stop_reason, blocks: reply.content.filter((b) => b.type === "text") }
    }
    let reply = await ask(request)
    // Now and then a sound reply comes back without its citations, or too close to a source. One more try usually mends it.
    const fault = reply.stop === "end_turn" ? faultIn(reply.blocks, sent) : null
    if (fault) {
      const second = await ask(withReminder(request, reminder(fault))).catch((e: Error) => {
        if (fault.kind === "sources") throw e
        usd += oneTry
        return null
      })
      // A reply that only came close to a source is still better than none, or one without sources.
      const worse = fault.kind === "copied" && (second?.stop !== "end_turn" || faultIn(second.blocks, sent)?.kind === "sources")
      if (second && !worse) reply = second
    }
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
