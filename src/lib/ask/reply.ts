import "server-only"
import { site } from "@/lib/content"

import type { Answer } from "./answer"
import { askClaude, type Question } from "./engine"
import { greetingText, type LibraryEntry, type WrittenEntry } from "./model"
import { readyReply } from "./ready"
import type { Settings } from "./settings"

export type Reply = { ok: true; answer: Answer; usd: number; ready: boolean } | { ok: false; reason: string; usd: number }

type Asked = Omit<Question, "library" | "name"> & { library: LibraryEntry[]; written: WrittenEntry[]; settings: Settings }

/** A ready answer when there is one, else the model's. `before` runs only when the model is needed, and may refuse. */
export async function answerQuestion(asked: Asked, before: () => boolean = () => true): Promise<Reply | null> {
  const { question, written, library, settings, past, page } = asked
  const ready = readyReply({ question, written, library, base: site.domain, greeting: greetingText(settings.greeting, settings.name) })
  if (ready) return { ok: true, answer: ready, usd: 0, ready: true }
  if (!before()) return null
  const outcome = await askClaude({ question, past, page, library, name: settings.name, model: settings.model })
  return outcome.ok ? { ...outcome, ready: false } : outcome
}
