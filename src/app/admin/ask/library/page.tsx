import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { LibraryManager } from "@/components/admin/LibraryManager"
import { previewKey } from "@/lib/admin/preview-key"
import { isSignedIn } from "@/lib/admin/session"
import { entryTokens, STAMPS } from "@/lib/ask/model"
import { alwaysTokens } from "@/lib/ask/pick"
import { askDir, assembleLibrary, readWritten } from "@/lib/ask/store"
import { textLabels, textsSummary } from "@/lib/ask/texts"
import { publications } from "@/lib/content"
import { isManuscript } from "@/lib/publication"

export const metadata: Metadata = { title: "AI assistant: library" }

const count = (n: number) => n.toLocaleString("en-US")

export default function LibraryPage() {
  return (
    <Suspense fallback={<p className="admin-muted">Loading…</p>}>
      <Library />
    </Suspense>
  )
}

async function Library() {
  await connection()
  if (!(await isSignedIn())) return <LoginForm next="ask/library" />
  const written = await readWritten()
  const library = assembleLibrary(written)
  const texts = textsSummary()
  return (
    <>
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link> / <Link href="/admin/ask">AI assistant</Link>
      </p>
      <h1 className="admin-h1">AI assistant: library</h1>
      <p className="admin-muted">What the assistant reads. Only approved entries, the full texts and the site’s own content are used.</p>
      {askDir() ? (
        <LibraryManager
          entries={written}
          tokens={alwaysTokens(library, textLabels())}
          publications={publications.map((p) => (isManuscript(p) ? { id: p.id, label: `${p.title} (${p.status})`, unpublished: true } : { id: p.id, label: `${p.title} (${p.kindLabel}, ${p.year})`, unpublished: false }))}
        />
      ) : (
        <p className="admin-note is-warn">Storage is not set up on this server. deploy/deploy.sh sets ASK_DIR on the next deploy.</p>
      )}
      {askDir() ? (
        <section className="admin-card">
          <h2 className="admin-h2">Full texts</h2>
          <p>
            {texts
              ? `${count(texts.works)} books, articles and reports, ${count(texts.pages)} pages, in ${count(texts.passages)} passages. The passages that match a question go with it. Visitors see what the assistant writes about them and the page numbers, never the texts.`
              : "No full texts are loaded, so the assistant answers from the entries alone."}
          </p>
          <details>
            <summary className="lib-summary">Key for loading texts</summary>
            <p className="admin-muted">Good for one hour, for the script that sends new texts to this server. Keep it to yourself.</p>
            <p id="texts-key" className="lib-answer lib-key">
              {previewKey("texts")}
            </p>
          </details>
        </section>
      ) : null}
      <details className="admin-card">
        <summary className="lib-summary">Read from the site itself, always current</summary>
        <ul className="lib-auto">
          {library
            .filter((e) => !e.id.startsWith("written-"))
            .map((e) => (
              <li key={e.id}>
                <h3 className="lib-auto-t">{e.title}</h3>
                <p className="admin-muted">
                  {STAMPS[e.stamp]}, about {entryTokens(e)} tokens
                </p>
                {e.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </li>
            ))}
        </ul>
      </details>
    </>
  )
}
