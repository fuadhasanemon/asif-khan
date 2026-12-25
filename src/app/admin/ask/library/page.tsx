import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { LibraryManager } from "@/components/admin/LibraryManager"
import { isSignedIn } from "@/lib/admin/session"
import { entryTokens, STAMPS } from "@/lib/ask/model"
import { alwaysTokens } from "@/lib/ask/pick"
import { askDir, assembleLibrary, readWritten } from "@/lib/ask/store"
import { publications } from "@/lib/content"
import { isManuscript } from "@/lib/publication"

export const metadata: Metadata = { title: "AI assistant: library" }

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
  return (
    <>
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link> / <Link href="/admin/ask">AI assistant</Link>
      </p>
      <h1 className="admin-h1">AI assistant: library</h1>
      <p className="admin-muted">What the assistant reads. Only approved entries and the site’s own content are used.</p>
      {askDir() ? (
        <LibraryManager
          entries={written}
          tokens={alwaysTokens(library)}
          publications={publications.filter((p) => !isManuscript(p)).map((p) => ({ id: p.id, label: `${p.title} (${p.kindLabel}, ${p.year})` }))}
        />
      ) : (
        <p className="admin-note is-warn">Storage is not set up on this server. deploy/deploy.sh sets ASK_DIR on the next deploy.</p>
      )}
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
