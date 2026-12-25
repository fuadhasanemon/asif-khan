"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import { MotionToggle, useMotionPaused } from "@/components/motion/MotionToggle"
import { CopyButton } from "@/components/site/CopyButton"
import { CurrentYear } from "@/components/site/CurrentYear"
import type { Answer } from "@/lib/ask/answer"
import { ASK_PATH, MAX_QUESTION, REQUESTS, type RequestKind } from "@/lib/ask/model"

import { Avatar } from "./Mark"
import { PrivacyDialog } from "./PrivacyDialog"
import { startRain, type Rain } from "./rain"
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
/** The three requests, as short buttons under the message box. */
const TOOLS: Record<RequestKind, { label: string; icon: React.ReactNode }> = {
  meeting: { label: "Meet", icon: <path d="M3.5 10h17M8 3v4M16 3v4M5.5 5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" /> },
  collaboration: { label: "Collaborate", icon: <path d="M12.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM20.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" /> },
  message: { label: "Message", icon: <path d="M4 5.5h16v11H11l-4.5 3.5v-3.5H4Z" /> },
}
const KINDS = Object.keys(TOOLS) as RequestKind[]

const REDUCED = "(prefers-reduced-motion: reduce)"
const useReducedMotion = () =>
  useSyncExternalStore(
    (changed) => {
      const query = matchMedia(REDUCED)
      query.addEventListener("change", changed)
      return () => query.removeEventListener("change", changed)
    },
    () => matchMedia(REDUCED).matches,
    () => false,
  )

type Props = { name: string; headline: string; rest: string; email: string; from: string | null; previewKey: string | null }

export function AskDesk({ name, headline, rest, email, from, previewKey }: Props) {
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
  /** False on the opening screen; true once there is something to read. */
  const talking = exchanges.length > 0 || busy || form !== null || thanks !== ""

  const sky = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const rain = useRef<Rain>(null)
  const [tipped, setTipped] = useState(false)
  const reduced = useReducedMotion()
  const still = useMotionPaused() || reduced
  useEffect(() => {
    const running = startRain({ canvas: sky.current!, places: () => ({ stage: stage.current, box: box.current }), still })
    rain.current = running
    return () => running.stop()
  }, [still])
  useEffect(() => rain.current?.refresh(), [talking])
  useEffect(() => {
    if (!tipped) return
    const id = setTimeout(() => setTipped(false), 520)
    return () => clearTimeout(id)
  }, [tipped])

  // Read after the first paint: the server can't know what this tab holds.
  useEffect(() => {
    const id = requestAnimationFrame(() => setSaved(recall()))
    return () => cancelAnimationFrame(id)
  }, [])
  useEffect(() => {
    if (asking) latest.current?.scrollIntoView({ block: "nearest" })
  }, [asking])

  /** Shows the whole answer, or its beginning when it is longer than the screen. */
  function showLatest() {
    const turn = latest.current
    turn?.scrollIntoView({ block: turn.offsetHeight > innerHeight - 300 ? "start" : "nearest" })
  }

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
    setQuestion("")
    // A message that got no answer goes back into the box, unless another one is being written there.
    const failed = (why: string) => {
      setProblem(why)
      setQuestion((now) => now || q)
      setStatus("")
    }
    setStatus(`${name} is looking that up`)
    try {
      const { ok, data } = await call("/api/ask", "POST", { question: q, chat, from })
      if (!ok || !data.answer) {
        failed(typeof data.error === "string" ? data.error : NO_ANSWER)
        return
      }
      const answer = data.answer as Answer
      const turn = typeof data.turn === "number" ? data.turn : null
      keep({ chat: typeof data.chat === "string" ? data.chat : chat, exchanges: [...exchanges, { key: exchanges.length, question: q, answer, turn, closed: data.closed === true, sent: false }] })
      setStatus(`${name}: ${answer.paragraphs.map((p) => p.map((s) => s.t).join("")).join(" ")}`)
    } catch {
      failed(NO_ANSWER)
    } finally {
      setAsking(null)
      requestAnimationFrame(showLatest)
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
    <div className={`chat${talking ? " is-talking" : ""}${form ? " has-form" : ""}`}>
      <canvas ref={sky} className="ask-sky" aria-hidden="true" />

      <div className={talking ? "sr" : "ask-hero"}>
        {talking ? null : (
          <div ref={stage} className={`ask-stage${tipped ? " is-tipped" : ""}`}>
            <Avatar />
            <button
              type="button"
              aria-label={`${name}. Press to throw the symbols in the air`}
              onClick={() => {
                setTipped(true)
                rain.current?.toss()
              }}
            />
          </div>
        )}
        <h1 id="ask-h">{headline}</h1>
        <p>{rest}</p>
      </div>

      {exchanges.length || busy ? (
        <ol className="chat-log" aria-label={`Conversation with ${name}`}>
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
              <div className="chat-wait">
                <Avatar />
              </div>
            </li>
          ) : null}
        </ol>
      ) : null}

      <p className={thanks ? "chat-thanks" : undefined} role="status">
        {thanks}
      </p>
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
      ) : null}

      <div className="ask-dock">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void ask(question)
          }}
        >
          {problem ? (
            <p className="chat-problem" role="alert">
              {problem}
            </p>
          ) : null}
          <div ref={box} className="ask-box">
            <label className="sr" htmlFor="ask-q">
              Your message
            </label>
            <textarea
              ref={field}
              id="ask-q"
              rows={1}
              maxLength={MAX_QUESTION}
              placeholder="Ask about Asif’s work"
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
            <button type="submit" className="ask-send" aria-label="Send" aria-disabled={busy || !question.trim()}>
              <Icon>
                <path d="M12 19V5M6 11l6-6 6 6" />
              </Icon>
            </button>
          </div>
        </form>
        {talking ? null : (
          <>
            <div className="ask-tools">
              {KINDS.map((k) => (
                <button key={k} type="button" title={REQUESTS[k]} onClick={() => open(k)}>
                  <Icon>{TOOLS[k].icon}</Icon>
                  {TOOLS[k].label}
                </button>
              ))}
            </div>
            <p className="ask-how">
              Ask about Asif’s papers, datasets and books. For essays, code or bigger research, please <a href={`mailto:${email}`}>email Asif</a>.
            </p>
          </>
        )}
        <div className="ask-fine">
          {talking ? null : (
            <p className="ask-credit">
              Engineered and powered by Guerrilla Solution. © <CurrentYear /> All rights reserved.
            </p>
          )}
          <p id="ask-notice">{name} can make mistakes. Chats are saved to improve it.</p>
          <PrivacyDialog name={name} />
          {exchanges.length ? (
            <button type="button" className={`ask-link${confirming ? " is-danger" : ""}`} onClick={() => void forget()} onBlur={() => setConfirming(false)} disabled={busy}>
              {confirming ? "Confirm: delete this chat" : "Delete this chat"}
            </button>
          ) : null}
          <MotionToggle />
        </div>
      </div>
      <p className="sr" role="status">
        {status}
      </p>
    </div>
  )
}

const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
)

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
      <Avatar />
      <span className="sr">{name}: </span>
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
