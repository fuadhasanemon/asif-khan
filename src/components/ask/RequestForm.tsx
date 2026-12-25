"use client"

import { useEffect, useRef, useState } from "react"

import { REQUEST_LIMITS as MAX, REQUESTS, type RequestKind } from "@/lib/ask/model"

type Props = {
  kind: RequestKind
  call: (path: string, method: string, body: unknown) => Promise<{ ok: boolean; data: Record<string, unknown> }>
  onClose: () => void
  /** The question a visitor already asked in the chat. */
  draft?: string
  /** Told the contact details left, which may be none for a direct question. */
  onSaved: (contact: string) => void
}

type Full = Exclude<RequestKind, "direct">
const ABOUT: Record<Full, string> = { meeting: "What would you like to discuss?", collaboration: "What is your idea, in one line?", message: "Subject" }
const MORE: Record<Full, string> = { meeting: "Anything Asif should know first (optional)", collaboration: "More about it (optional)", message: "Your message" }

/** A request goes to Asif's admin panel and inbox. Nothing typed here reaches the AI. */
export function RequestForm({ kind, call, draft, onClose, onSaved }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [problem, setProblem] = useState("")
  const [sending, setSending] = useState(false)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest("form")?.scrollIntoView({ block: "start" })
  }, [])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sending) return
    const values = Object.fromEntries(new FormData(e.currentTarget))
    setProblem("")
    setSending(true)
    const failed = "Your request could not be sent. Please check your connection and try again."
    try {
      const { ok, data } = await call("/api/ask/request", "POST", { ...values, kind })
      if (ok) onSaved(String(values.email ?? "").trim())
      else setProblem(typeof data.error === "string" ? data.error : failed)
    } catch {
      setProblem(failed)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="ask-form" onSubmit={(e) => void submit(e)} aria-labelledby="ask-form-h">
      <h2 id="ask-form-h" ref={heading} tabIndex={-1}>
        {REQUESTS[kind]}
      </h2>
      {kind === "direct" ? (
        <>
          <p className="ask-form-lead is-wide">Asif reads this himself and will get back to you. If you want to be notified of his reply, leave your email address or another way to reach you.</p>
          <label className="is-wide">
            Your question
            <textarea name="details" rows={4} maxLength={MAX.details} required defaultValue={draft} />
          </label>
          <label>
            Your email or other contact (optional)
            <input name="email" maxLength={MAX.email} autoComplete="email" />
          </label>
          <label>
            Your name (optional)
            <input name="name" maxLength={MAX.name} autoComplete="name" />
          </label>
        </>
      ) : (
        <>
          <label>
            Your name
            <input name="name" required maxLength={MAX.name} autoComplete="name" />
          </label>
          <label>
            Your email
            <input name="email" type="email" required maxLength={MAX.email} autoComplete="email" />
          </label>
          <label className="is-wide">
            {ABOUT[kind]}
            <input name="subject" required maxLength={MAX.subject} />
          </label>
          {kind === "meeting" ? (
            <label className="is-wide">
              Two or three times that suit you, with your time zone
              <textarea name="times" required rows={2} maxLength={MAX.times} placeholder="For example: Tuesday 12 January, 10 am, New York" />
            </label>
          ) : null}
          <label className="is-wide">
            {MORE[kind]}
            <textarea name="details" rows={4} maxLength={MAX.details} required={kind === "message"} />
          </label>
        </>
      )}
      <label className="ask-form-trap" aria-hidden="true">
        Leave this empty
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      {problem ? (
        <p className="chat-problem is-wide" role="alert">
          {problem}
        </p>
      ) : null}
      <p className="chat-notice is-wide">Only Asif sees this. It is not sent to the AI, and it is deleted from this site after six months.</p>
      <p className="chat-next is-wide">
        <button type="submit" className="btn btn-ink" aria-disabled={sending}>
          {sending ? "Sending…" : "Send to Asif"}
        </button>
        <button type="button" className="btn btn-line" onClick={onClose}>
          Cancel
        </button>
      </p>
    </form>
  )
}
