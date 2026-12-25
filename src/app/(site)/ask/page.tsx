import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"

import { AskDesk } from "@/components/ask/AskDesk"
import { SectionHead } from "@/components/sections/SectionHead"
import { validPreviewKey } from "@/lib/admin/preview-key"
import { readTally, type Tally } from "@/lib/ask/db"
import { ASK_PATH, ASK_TITLE, greetingText, paragraphsOf } from "@/lib/ask/model"
import { askIsPublic, readSettings } from "@/lib/ask/settings"
import { readWritten } from "@/lib/ask/store"
import { site } from "@/lib/content"

export const metadata: Metadata = {
  title: ASK_TITLE,
  description: "Ask about Asif's work, request a meeting, or propose a collaboration.",
  alternates: { canonical: ASK_PATH },
}

const MAX_STARTERS = 4
const MAX_NOTES = 5
/** The tally stays hidden until it means something. */
const TALLY_FROM = 100

export default function AskPage({ searchParams }: PageProps<"/ask">) {
  return (
    <section className="section first page-top ask" aria-labelledby="ask-h">
      <div className="wrap">
        <SectionHead id="ask" title={ASK_TITLE} intro="Ask about his work, request a meeting, or propose a collaboration." level={1} />
        <Suspense fallback={<div className="ask-wait" />}>
          <Desk searchParams={searchParams} />
        </Suspense>
      </div>
    </section>
  )
}

/** While hidden, src/proxy.ts already answers 404; this check covers every other way in. */
async function Desk({ searchParams }: Pick<PageProps<"/ask">, "searchParams">) {
  await connection()
  const { preview, from } = await searchParams
  const key = typeof preview === "string" && validPreviewKey("ask", preview) ? preview : null
  const isPublic = await askIsPublic()
  if (!key && !isPublic) notFound()

  const { name, greeting } = await readSettings()
  const approved = (await readWritten()).filter((e) => e.state === "approved")
  const starters = approved.map((e) => e.starter).filter(Boolean).slice(0, MAX_STARTERS)
  const notes = approved
    .filter((e) => e.kind === "note")
    .sort((a, b) => (b.approved ?? "").localeCompare(a.approved ?? ""))
    .slice(0, MAX_NOTES)
  return (
    <>
      {key ? (
        <p className="ask-preview">Preview. {isPublic ? "Everyone can see this page." : "Only you can see this page. This link works for an hour."}</p>
      ) : null}
      <div className="ask-room">
        <AskDesk name={name} greeting={greetingText(greeting, name)} email={site.contact.email} starters={starters} from={typeof from === "string" ? from : null} previewKey={key} />
        <aside className="ask-side">
          {notes.length ? (
            <section aria-labelledby="ask-notes">
              <h2 className="ask-side-h" id="ask-notes">
                Recently answered
              </h2>
              {notes.map((n) => (
                <details key={n.id} className="ask-note">
                  <summary>{n.title}</summary>
                  {paragraphsOf(n.text).map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </details>
              ))}
            </section>
          ) : null}
          <TallyBlock tally={tallySafely()} />
          <section id="ask-privacy" aria-labelledby="ask-privacy-h" tabIndex={-1}>
            <h2 className="ask-side-h" id="ask-privacy-h">
              Privacy note
            </h2>
            <p>Common questions have ready answers. Any other message goes to Anthropic, the company that runs the AI model Claude, which writes the answer.</p>
            <p>
              Chats are saved on this site’s own server. Email addresses, phone numbers and long numbers are removed first, and no IP address is saved with a chat.
              To limit how much one visitor can send in a day, the site remembers a scrambled form of your address for less than 24 hours.
            </p>
            <p>
              What you write in a request form goes only to Asif. It is kept apart from the chats, never sent to the AI, and deleted after six months. To have it deleted
              sooner, email him.
            </p>
            <p>“Delete this chat” removes it at once. Every chat is deleted after 12 months. Deleted chats and requests leave the backups within seven days.</p>
          </section>
        </aside>
      </div>
    </>
  )
}

function tallySafely(): Tally | null {
  try {
    const t = readTally()
    return t.asked >= TALLY_FROM ? t : null
  } catch (e) {
    console.error("Tally not readable:", (e as Error).message)
    return null
  }
}

function TallyBlock({ tally }: { tally: Tally | null }) {
  if (!tally) return null
  return (
    <section aria-labelledby="ask-tally">
      <h2 className="ask-side-h" id="ask-tally">
        So far
      </h2>
      <dl className="ask-tally">
        <div>
          <dt>Asked</dt>
          <dd>{tally.asked}</dd>
        </div>
        <div>
          <dt>Answered from the record</dt>
          <dd>{tally.answered}</dd>
        </div>
        <div>
          <dt>Not on record</dt>
          <dd>{tally.none}</dd>
        </div>
      </dl>
    </section>
  )
}
