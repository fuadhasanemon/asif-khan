"use client"

import { useEffect, useRef, useState } from "react"

import { CopyButton } from "@/components/site/CopyButton"
import type { Answer } from "@/lib/ask/answer"
import { ASK_PATH, MAX_QUESTION, REQUESTS, type RequestKind } from "@/lib/ask/model"

import { RequestForm } from "./RequestForm"

type Call = (path: string, method: string, body: unknown) => Promise<{ ok: boolean; data: Record<string, unknown> }>
type Exchange = { key: number; question: string; answer: Answer; turn: number | null; closed: boolean; sent: boolean }
type Saved = { chat: string | null; exchanges: Exchange[] }

/** Kept for this tab only, so a visitor who follows a source can come back to the answer and still delete the chat. */
const STORE = "asif-assistant"
const EMPTY: Saved = { chat: null, exchanges: [] }

function recall(): Saved {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null") as Saved | null
    return saved && Array.isArray(saved.exchanges) ? saved : EMPTY
  } catch {
    return EMPTY
  }
}
function remember(saved: Saved) {
  try {
    if (saved.exchanges.length) sessionStorage.setItem(STORE, JSON.stringify(saved))
    else sessionStorage.removeItem(STORE)
  } catch {
    // Storage is off: the chat then lasts until the page is left.
  }
}

const NO_ANSWER = "No answer came back. Please check your connection and try again."
const KINDS = Object.keys(REQUESTS) as RequestKind[]

type Props = { name: string; greeting: string; email: string; starters: string[]; from: string | null; previewKey: string | null }

export function AskDesk({ name, greeting, email, starters, from, previewKey }: Props) {
  const [{ chat, exchanges }, setSaved] = useState<Saved>(EMPTY)
  const [question, setQuestion] = useState("")
  const [asking, setAsking] = useState<string | null>(null)
  const [form, setForm] = useState<RequestKind | null>(null)
  const [thanks, setThanks] = useState("")
  const [problem, setProblem] = useState("")
  const [status, setStatus] = useState("")
  const [confirming, setConfirming] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const latest = useRef<HTMLLIElement>(null)
  const busy = asking !== null

  // Read after the first paint: the server can't know what this tab holds.
  useEffect(() => {
    const id = requestAnimationFrame(() => setSaved(recall()))
    return () => cancelAnimationFrame(id)
  }, [])
  useEffect(() => {
    if (asking) latest.current?.scrollIntoView({ block: "nearest" })
  }, [asking])

  function keep(next: Saved) {
    setSaved(next)
    remember(next)
  }

  const call: Call = async (path, method, body) => {
    const res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", ...(previewKey ? { "x-ask-preview": previewKey } : {}) },
      body: JSON.stringify(body),
    })
    return { ok: res.ok, data: (await res.json().catch(() => ({}))) as Record<string, unknown> }
  }

  async function ask(text: string) {
    const q = text.trim()
    if (busy) return
    if (!q) {
      setProblem("Write a message first.")
      field.current?.focus()
      return
    }
    setProblem("")
    setThanks("")
    setAsking(q)
    setStatus(`${name} is looking that up`)
    try {
      const { ok, data } = await call("/api/ask", "POST", { question: q, chat, from })
      if (!ok || !data.answer) {
        setProblem(typeof data.error === "string" ? data.error : NO_ANSWER)
        setStatus("")
        return
      }
      const answer = data.answer as Answer
      const turn = typeof data.turn === "number" ? data.turn : null
      keep({ chat: typeof data.chat === "string" ? data.chat : chat, exchanges: [...exchanges, { key: exchanges.length, question: q, answer, turn, closed: data.closed === true, sent: false }] })
      setQuestion("")
      setStatus(`${name}: ${answer.paragraphs.map((p) => p.map((s) => s.t).join("")).join(" ")}`)
    } catch {
      setProblem(NO_ANSWER)
      setStatus("")
    } finally {
      setAsking(null)
      requestAnimationFrame(() => latest.current?.scrollIntoView({ block: "nearest" }))
    }
  }

  async function send(exchange: Exchange) {
    setProblem("")
    const { ok } = await call("/api/ask/send", "POST", { chat, turn: exchange.turn }).catch(() => ({ ok: false }))
    if (!ok) return setProblem("The question could not be sent. Please try again.")
    keep({ chat, exchanges: exchanges.map((x) => (x.key === exchange.key ? { ...x, sent: true } : x)) })
    setStatus("Your question was sent to Asif.")
  }

  async function forget() {
    if (!confirming) return setConfirming(true)
    setConfirming(false)
    setProblem("")
    if (chat) {
      const { ok } = await call("/api/ask", "DELETE", { chat }).catch(() => ({ ok: false }))
      if (!ok) return setProblem("The chat could not be deleted. Please try again.")
    }
    keep(EMPTY)
    setStatus("This chat was deleted.")
    field.current?.focus()
  }

  function open(kind: RequestKind) {
    setThanks("")
    setForm(kind)
  }

  return (
    <div className="chat">
      <ol className="chat-log" aria-label={`Conversation with ${name}`}>
        <li className="chat-turn">
          <p className="chat-who">{name}</p>
          <p className="chat-greeting">{greeting}</p>
        </li>
        {exchanges.map((x, i) => (
          <li key={x.key} className="chat-turn" ref={i === exchanges.length - 1 && !busy ? latest : undefined}>
            <p className="chat-you">
              <span className="sr">You: </span>
              {x.question}
            </p>
            <Reply name={name} email={email} exchange={x} onOpen={open} onSend={() => void send(x)} />
          </li>
        ))}
        {busy ? (
          <li className="chat-turn" ref={latest} aria-hidden="true">
            <p className="chat-you">{asking}</p>
            <p className="chat-wait">One moment</p>
          </li>
        ) : null}
      </ol>

      {form ? (
        <RequestForm
          key={form}
          kind={form}
          call={call}
          onClose={() => {
            setForm(null)
            field.current?.focus()
          }}
          onSaved={() => {
            setForm(null)
            setThanks(
              form === "meeting"
                ? "Thank you. Your request has reached Asif, who will reply by email if the meeting can go ahead. Nothing is booked yet."
                : "Thank you. This has reached Asif, who will reply by email if a reply is needed.",
            )
            field.current?.focus()
          }}
        />
      ) : (
        <>
          <p className={thanks ? "chat-thanks" : undefined} role="status">
            {thanks}
          </p>
          <ul className="chat-offers" aria-label={`What ${name} can pass on to Asif`}>
            {KINDS.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => open(k)}>
                  {REQUESTS[k]}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {!exchanges.length && !busy && !form && starters.length ? (
        <section aria-labelledby="ask-start">
          <h2 className="ask-side-h" id="ask-start">
            Common questions
          </h2>
          <ul className="ask-starters">
            {starters.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => void ask(s)}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <form
        className="chat-write"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(question)
        }}
      >
        <label className="chat-label" htmlFor="ask-q">
          Your message
        </label>
        <div className="chat-row">
          <textarea
            ref={field}
            id="ask-q"
            className="chat-field"
            rows={2}
            maxLength={MAX_QUESTION}
            value={question}
            aria-describedby="ask-notice"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, Shift+Enter starts a new line. Not while an input method is composing a word.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void ask(question)
              }
            }}
          />
          <button type="submit" className="btn btn-ink" aria-disabled={busy}>
            Send
          </button>
        </div>
        {problem ? (
          <p className="chat-problem" role="alert">
            {problem}
          </p>
        ) : null}
        <p className="chat-notice" id="ask-notice">
          Chats are saved to improve this assistant. Please do not include personal details. <a href="#ask-privacy">Privacy note</a>
        </p>
      </form>
      <p className="ask-disclaimer">AI assistant. It can make mistakes. Not a statement by Asif Khan.</p>
      <p className="sr" role="status">
        {status}
      </p>
      {exchanges.length ? (
        <p className="ask-forget">
          <button type="button" className={confirming ? "is-danger" : undefined} onClick={() => void forget()} onBlur={() => setConfirming(false)} disabled={busy}>
            {confirming ? "Confirm: delete this chat" : "Delete this chat"}
          </button>
        </p>
      ) : null}
    </div>
  )
}

/** The answer with its sources, as plain text for someone else's page. */
function copyWithSource(a: Answer): string {
  const text = a.paragraphs.map((p) => p.map((s) => s.t).join("")).join("\n\n")
  const sources = a.sources.map((s) => [s.authors, s.year && `(${s.year}).`, `${s.title}.`, s.link].filter(Boolean).join(" "))
  const page = `AI-generated answer from asifkhan.net (https://asifkhan.net${ASK_PATH})`
  return [text, `Sources:\n${sources.join("\n")}`, page].join("\n\n")
}

type ReplyProps = { name: string; email: string; exchange: Exchange; onOpen: (kind: RequestKind) => void; onSend: () => void }

function Reply({ name, email, exchange, onOpen, onSend }: ReplyProps) {
  const { answer } = exchange
  const offers = answer.offers ?? []
  const unknown = answer.stamps.includes("none") && exchange.turn !== null && !exchange.closed
  return (
    <div className="chat-reply">
      <p className="chat-who">{name}</p>
      {answer.paragraphs.map((p, i) => (
        <p key={i}>
          {p.map((s, j) =>
            s.href ? (
              <a key={j} href={s.href}>
                {s.t}
              </a>
            ) : (
              <span key={j}>{s.t}</span>
            ),
          )}
        </p>
      ))}
      {offers.length || unknown ? (
        <p className="chat-next">
          {offers.map((o) =>
            o === "email" ? (
              <a key={o} href={`mailto:${email}`} className="btn btn-line">
                Email Asif
              </a>
            ) : (
              <button key={o} type="button" className="btn btn-line" onClick={() => onOpen(o)}>
                {REQUESTS[o]}
              </button>
            ),
          )}
          {unknown ? (
            exchange.sent ? (
              <span className="chat-sent">Sent to Asif</span>
            ) : (
              <button type="button" className="btn btn-line" onClick={onSend}>
                Send this question to Asif
              </button>
            )
          ) : null}
        </p>
      ) : null}
      {answer.sources.length ? (
        <div className="chat-sources">
          <p>
            {answer.sources.length === 1 ? "Source: " : "Sources: "}
            {answer.sources.map((s, i) => (
              <span key={`${s.link} ${s.title}`}>
                {i ? "; " : ""}
                <SourceName link={s.link} title={s.title} />
                {s.year && s.stamp !== "reading" ? ` (${s.year})` : ""}
              </span>
            ))}
          </p>
          <CopyButton className="chat-copy" text={copyWithSource(answer)} label="Copy with source" doneLabel="Answer copied" failLabel="Copy blocked; select the text" />
        </div>
      ) : null}
    </div>
  )
}

/** An entry with no page of its own points back here, so it is named without a link. */
const SourceName = ({ link, title }: { link: string; title: string }) => (link.endsWith(ASK_PATH) ? title : <a href={link}>{title}</a>)
