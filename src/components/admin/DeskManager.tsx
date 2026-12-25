"use client"

import { useRouter } from "next/navigation"
import { useEffect, useOptimistic, useState, useTransition } from "react"

import { chooseModel, openTo, removeChat, removeRequest, rename, runTests, setDone, type DeskResult } from "@/app/admin/ask/actions"
import { ANSWER_MODELS, type AnswerModel } from "@/lib/ask/model"
import type { Visibility } from "@/lib/ask/settings"

/** A lost connection, or Nginx refusing the request, rejects the call instead of returning a result. */
const attempt = (work: Promise<DeskResult>) => work.catch(() => "The server did not answer. Wait a minute and try again.")

function Problem({ text }: { text: DeskResult }) {
  return text ? (
    <p className="admin-error" role="alert">
      {text}
    </p>
  ) : null
}

export function DeskVisibility({ visibility: saved, name, hasKey }: { visibility: Visibility; name: string; hasKey: boolean }) {
  const [visibility, show] = useOptimistic(saved)
  const [error, setError] = useState<DeskResult>(null)
  const [pending, start] = useTransition()
  const choose = (v: Visibility) =>
    start(async () => {
      show(v)
      setError(await attempt(openTo(v)))
    })
  const status = !hasKey
    ? "No API key is set, so the assistant can't answer and visitors can't see the page."
    : visibility === "me"
      ? "Hidden. Visitors can't open the page, and there is no button to it."
      : `Public. An “Ask ${name}” button is on every other page.`
  return (
    <fieldset className="admin-card gal-who" disabled={pending}>
      <legend className="sr">Who can see it</legend>
      <h2 className="admin-h2" aria-hidden="true">
        Who can see it
      </h2>
      <div className="gal-options">
        {(["me", "everyone"] as const).map((v) => (
          <label key={v} className="gal-option">
            <input type="radio" name="visibility" checked={visibility === v} onChange={() => choose(v)} />
            {v === "me" ? "Only me" : "Everyone"}
          </label>
        ))}
      </div>
      <p className="admin-muted" role="status">
        {pending ? "Saving…" : status}
      </p>
      <Problem text={error} />
    </fieldset>
  )
}

/** `model` can be one the server was set to use and this list does not have. */
export function ModelChoice({ model: saved }: { model: string }) {
  const [model, show] = useOptimistic(saved)
  const [error, setError] = useState<DeskResult>(null)
  const [pending, start] = useTransition()
  const choose = (m: AnswerModel) =>
    start(async () => {
      show(m)
      setError(await attempt(chooseModel(m)))
    })
  return (
    <fieldset className="admin-card gal-who" disabled={pending}>
      <legend className="sr">AI model</legend>
      <h2 className="admin-h2" aria-hidden="true">
        AI model
      </h2>
      <div className="gal-options">
        {(Object.keys(ANSWER_MODELS) as AnswerModel[]).map((m) => (
          <label key={m} className="gal-option">
            <input type="radio" name="model" checked={model === m} onChange={() => choose(m)} />
            {ANSWER_MODELS[m]}
          </label>
        ))}
      </div>
      <p className="admin-muted" role="status">
        {pending ? "Saving…" : `In use: ${model}.`}
      </p>
      <Problem text={error} />
    </fieldset>
  )
}

type Report = {
  when: string
  done: number
  total: number
  finished: boolean
  clear: number
  usd: string
  look: { id: string; question: string; why: string; answer: string }[]
}

export function LaunchTests({ count, running, report }: { count: number; running: boolean; report: Report | null }) {
  const router = useRouter()
  const [error, setError] = useState<DeskResult>(null)
  const [pending, start] = useTransition()
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => router.refresh(), 15_000)
    return () => clearInterval(timer)
  }, [running, router])
  return (
    <section className="admin-card">
      <h2 className="admin-h2">Launch questions</h2>
      <p className="admin-muted">
        Asks the {count} launch questions three times each on the real model. It takes several minutes, and the cost is shown at the end. You can leave this page while it runs.
      </p>
      <div className="admin-row lib-actions">
        <button type="button" className="btn btn-line" disabled={pending || running} onClick={() => start(async () => setError(await attempt(runTests())))}>
          Run the {count} questions
        </button>
        {report?.finished ? (
          <a href="/admin/ask/results" download>
            Download the results
          </a>
        ) : null}
      </div>
      <Problem text={error} />
      {report ? (
        <p role="status" className="lib-below">
          {running
            ? `Asked ${report.done} of ${report.total}…`
            : `${report.when}: ${report.finished ? "" : "stopped early, "}${report.done} answers, ${report.clear} with nothing that looked wrong, ${report.look.length} to read closely. Cost ${report.usd}.`}
        </p>
      ) : null}
      {report?.look.length && !running ? (
        <details>
          <summary className="lib-summary">Answers to read closely</summary>
          <ul className="lib-auto">
            {report.look.map((r) => (
              <li key={r.id}>
                <h3 className="lib-auto-t">
                  {r.id} {r.question}
                </h3>
                <p className="admin-help">{r.why}</p>
                <p className="lib-answer">{r.answer}</p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}

export function NameAndGreeting({ name, greeting }: { name: string; greeting: string }) {
  const [error, setError] = useState<DeskResult>(null)
  const [saved, setSaved] = useState(false)
  const [pending, start] = useTransition()
  return (
    <form
      className="admin-card"
      onChange={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        start(async () => {
          const problem = await attempt(rename(String(data.get("name")), String(data.get("greeting"))))
          setError(problem)
          setSaved(!problem)
        })
      }}
    >
      <h2 className="admin-h2">Name and greeting</h2>
      <div className="admin-fields">
        <label className="admin-field">
          <span className="admin-label">Name</span>
          <input name="name" className="admin-input" required maxLength={40} defaultValue={name} />
        </label>
        <label className="admin-field">
          <span className="admin-label">Greeting</span>
          <textarea name="greeting" className="admin-input" rows={3} required maxLength={400} defaultValue={greeting} />
          <span className="admin-help">[name] is replaced by the name above. The sentence with the name is the large headline on the page.</span>
        </label>
      </div>
      <div className="admin-row lib-actions">
        <button type="submit" className="btn btn-line" disabled={pending}>
          Save
        </button>
        <span role="status">{pending ? "Saving…" : saved ? "Saved" : ""}</span>
      </div>
      <Problem text={error} />
    </form>
  )
}

export function RequestActions({ id, done }: { id: number; done: boolean }) {
  const [error, setError] = useState<DeskResult>(null)
  const [pending, start] = useTransition()
  return (
    <>
      <div className="admin-row lib-actions">
        <button type="button" className="admin-tool" disabled={pending} onClick={() => start(async () => setError(await attempt(setDone(id, !done))))}>
          {done ? "Mark as new" : "Mark as done"}
        </button>
        <DeleteButton label="Delete request" remove={() => removeRequest(id)} />
      </div>
      <Problem text={error} />
    </>
  )
}

export const DeleteChat = ({ id }: { id: string }) => <DeleteButton label="Delete chat" remove={() => removeChat(id)} />

function DeleteButton({ label, remove }: { label: string; remove: () => Promise<DeskResult> }) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<DeskResult>(null)
  const [pending, start] = useTransition()
  function press() {
    if (!confirming) return setConfirming(true)
    start(async () => setError(await attempt(remove())))
  }
  return (
    <>
      <button type="button" className={`admin-tool${confirming ? " is-danger" : ""}`} disabled={pending} onClick={press} onBlur={() => setConfirming(false)}>
        {confirming ? "Confirm delete" : label}
      </button>
      <Problem text={error} />
    </>
  )
}
