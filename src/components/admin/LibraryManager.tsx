"use client"

import { useRef, useState, useTransition } from "react"

import { addDrafts, approveMany, remove, save, type LibraryResult } from "@/app/admin/ask/library/actions"
import { MAX_ENTRY_CHARS, MAX_LIBRARY_TOKENS, WRITTEN_KINDS, type WrittenDetails, type WrittenEntry, type WrittenKind } from "@/lib/ask/model"

type Choice = { id: string; label: string; unpublished: boolean }

/** A lost connection, or Nginx refusing the request, rejects the call instead of returning a result. */
const attempt = (work: Promise<LibraryResult>) =>
  work.catch((): LibraryResult => ({ ok: false, text: "The server did not answer. Wait a minute and try again." }))

const count = (n: number) => n.toLocaleString("en-US")

function Note({ note }: { note: LibraryResult | null }) {
  return (
    <p className={note?.ok === false ? "admin-error" : "admin-ok"} role="status">
      {note?.text}
    </p>
  )
}

export function LibraryManager({ entries, tokens, publications }: { entries: WrittenEntry[]; tokens: number; publications: Choice[] }) {
  const drafts = entries.filter((e) => e.state === "draft")
  const approved = entries.filter((e) => e.state === "approved")
  return (
    <>
      <section className="admin-card">
        <h2 className="admin-h2" id="lib-size">
          Size
        </h2>
        <p>
          About {count(tokens)} of {count(MAX_LIBRARY_TOKENS)} tokens go with every question. A token is roughly three quarters of an English word. Of the books and
          articles, only the titles count here: the notes and passages that match a question are added to it.
        </p>
        <progress className="lib-meter" max={MAX_LIBRARY_TOKENS} value={tokens} aria-labelledby="lib-size" />
      </section>
      <Drafts drafts={drafts} publications={publications} />
      <section className="admin-card">
        <h2 className="admin-h2">Approved ({approved.length})</h2>
        {approved.length ? (
          <ul className="admin-list">
            {approved.map((e) => (
              <li key={e.id} className="admin-card-item">
                <Editor entry={e} publications={publications}>
                  <span className="admin-summary-t">{e.title}</span>
                  <span className="admin-help">{WRITTEN_KINDS[e.kind].label}</span>
                </Editor>
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-muted">Nothing approved yet.</p>
        )}
      </section>
      <Import />
      <section className="admin-card">
        <details>
          <summary className="lib-summary">Write a new entry</summary>
          <NewEntry publications={publications} />
        </details>
      </section>
    </>
  )
}

/** The form is made when it is first opened: a page may hold hundreds of entries. */
function Editor({ entry, publications, children }: { entry: WrittenEntry; publications: Choice[]; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false)
  return (
    <details onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="admin-summary">{children}</summary>
      {/* A save moves the entry or changes `updated`, which gives the form its saved text back. */}
      {opened ? <EntryForm key={entry.updated} entry={entry} publications={publications} /> : null}
    </details>
  )
}

/** The order in which drafts are easiest to read and approve. */
const GROUPS: WrittenKind[] = ["about", "answer", "manuscript", "article", "dataset", "note", "reading"]

function Drafts({ drafts, publications }: { drafts: WrittenEntry[]; publications: Choice[] }) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [note, setNote] = useState<LibraryResult | null>(null)
  const [pending, start] = useTransition()
  const picked = drafts.filter((e) => chosen.has(e.id))
  const choose = (items: WrittenEntry[], on: boolean) =>
    setChosen((was) => {
      const next = new Set(was)
      for (const e of items) {
        if (on) next.add(e.id)
        else next.delete(e.id)
      }
      return next
    })
  const approve = () =>
    start(async () => {
      setNote(await attempt(approveMany(picked.map((e) => ({ id: e.id, updated: e.updated })))))
      setChosen(new Set())
    })
  return (
    <section className="admin-card">
      <h2 className="admin-h2">Waiting for your approval ({drafts.length})</h2>
      {drafts.length ? <p className="admin-muted">Tick the entries you have read and agree with, then approve them together. To correct one, open “Edit or remove”.</p> : <p className="admin-muted">No drafts.</p>}
      {GROUPS.map((kind) => {
        const items = drafts.filter((e) => e.kind === kind).sort((a, b) => a.title.localeCompare(b.title, "en"))
        if (!items.length) return null
        const all = items.every((e) => chosen.has(e.id))
        return (
          <details key={kind} className="lib-group">
            <summary className="lib-summary">
              {WRITTEN_KINDS[kind].label} ({items.length})
            </summary>
            <label className="gal-option">
              <input type="checkbox" checked={all} onChange={(e) => choose(items, e.target.checked)} />
              Choose all {items.length} in this group
            </label>
            <ul className="admin-list">
              {items.map((e) => (
                <li key={e.id} className="admin-card-item lib-draft">
                  <label className="lib-pick">
                    <input type="checkbox" checked={chosen.has(e.id)} onChange={(ev) => choose([e], ev.target.checked)} />
                    <span className="admin-summary-t">{e.title}</span>
                  </label>
                  <p className="lib-answer">{e.text}</p>
                  <Editor entry={e} publications={publications}>
                    <span className="admin-help">Edit or remove</span>
                  </Editor>
                </li>
              ))}
            </ul>
          </details>
        )
      })}
      <div className={picked.length ? "admin-row lib-bar" : "admin-row"}>
        {drafts.length ? (
          <button type="button" className="btn btn-ink" disabled={pending || !picked.length} onClick={approve}>
            {pending ? "Approving…" : `Approve chosen (${picked.length})`}
          </button>
        ) : null}
        <Note note={note} />
      </div>
    </section>
  )
}

function Import() {
  const form = useRef<HTMLFormElement>(null)
  const [note, setNote] = useState<LibraryResult | null>(null)
  const [pending, start] = useTransition()
  function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    start(async () => {
      const result = await attempt(addDrafts(data))
      setNote(result)
      if (result.ok) form.current?.reset()
    })
  }
  return (
    <form ref={form} className="admin-card admin-fields" onSubmit={upload}>
      <div>
        <h2 className="admin-h2">Add drafts from a file</h2>
        <p className="admin-muted">Everything in the file arrives as a draft. Nothing is approved for you.</p>
      </div>
      <label className="admin-field">
        <span className="admin-label">Drafts file (.json)</span>
        <input name="drafts" type="file" accept="application/json,.json" required className="admin-file-input" />
      </label>
      <div className="admin-row">
        <button type="submit" className="btn btn-line" disabled={pending}>
          {pending ? "Adding…" : "Add drafts"}
        </button>
        <Note note={note} />
      </div>
    </form>
  )
}

/** Starts over with an empty form after each saved entry. */
function NewEntry({ publications }: { publications: Choice[] }) {
  const [n, setN] = useState(0)
  const [note, setNote] = useState<LibraryResult | null>(null)
  return (
    <>
      <EntryForm
        key={n}
        publications={publications}
        onSaved={(result) => {
          setNote(result)
          setN(n + 1)
        }}
      />
      <Note note={note} />
    </>
  )
}

function EntryForm({ entry, publications, onSaved }: { entry?: WrittenEntry; publications: Choice[]; onSaved?: (r: LibraryResult) => void }) {
  const form = useRef<HTMLFormElement>(null)
  const [kind, setKind] = useState<WrittenKind>(entry?.kind ?? "note")
  const [note, setNote] = useState<LibraryResult | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, start] = useTransition()
  const about = kind === "article" || kind === "dataset" || kind === "manuscript"

  function submit(approve: boolean) {
    if (!form.current?.reportValidity()) return
    const data = new FormData(form.current)
    const get = (name: string) => String(data.get(name) ?? "")
    const details: WrittenDetails = {
      kind,
      title: get("title"),
      text: get("text"),
      publication: about ? get("publication") || null : null,
      links: get("links").split(/\s+/).filter(Boolean),
      starter: get("starter"),
    }
    start(async () => {
      const result = await attempt(save(entry?.id ?? null, details, approve))
      setNote(result)
      if (result.ok) onSaved?.(result)
    })
  }
  function drop() {
    if (!entry) return
    if (!confirming) return setConfirming(true)
    start(async () => setNote(await attempt(remove(entry.id))))
  }

  return (
    <form ref={form} className="admin-fields" onSubmit={(e) => e.preventDefault()}>
      <label className="admin-field">
        <span className="admin-label">Kind</span>
        <select className="admin-input" value={kind} onChange={(e) => setKind(e.target.value as WrittenKind)}>
          {Object.entries(WRITTEN_KINDS).map(([value, k]) => (
            <option key={value} value={value}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      {about ? (
        <label className="admin-field">
          <span className="admin-label">Paper or dataset it explains</span>
          <select key={kind === "manuscript" ? "unpublished" : "published"} name="publication" className="admin-input" required defaultValue={entry?.publication ?? ""}>
            <option value="">Choose one</option>
            {publications.filter((p) => p.unpublished === (kind === "manuscript")).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="admin-field">
        <span className="admin-label">Title</span>
        <input name="title" className="admin-input" required maxLength={200} defaultValue={entry?.title} />
      </label>
      <label className="admin-field">
        <span className="admin-label">Text</span>
        <textarea name="text" className="admin-input" required rows={12} maxLength={MAX_ENTRY_CHARS} defaultValue={entry?.text} />
        <span className="admin-help">Leave an empty line between paragraphs. The assistant cites one paragraph at a time.</span>
      </label>
      <label className="admin-field">
        <span className="admin-label">Links the assistant may give (optional, one on each line)</span>
        <textarea name="links" className="admin-input" rows={2} defaultValue={entry?.links.join("\n")} />
      </label>
      <label className="admin-field">
        <span className="admin-label">Another way to ask it (optional)</span>
        <input name="starter" className="admin-input" maxLength={200} defaultValue={entry?.starter} />
        <span className="admin-help">For a ready answer: a visitor who asks this question gets the same answer.</span>
      </label>
      <div className="admin-row lib-actions">
        <button type="button" className="btn btn-ink" disabled={pending} onClick={() => submit(true)}>
          Save and approve
        </button>
        <button type="button" className="btn btn-line" disabled={pending} onClick={() => submit(false)}>
          Save as draft
        </button>
        {entry ? (
          <button type="button" className={`admin-tool${confirming ? " is-danger" : ""}`} onClick={drop} onBlur={() => setConfirming(false)} disabled={pending}>
            {confirming ? "Confirm remove" : "Remove"}
          </button>
        ) : null}
      </div>
      <Note note={note} />
    </form>
  )
}
