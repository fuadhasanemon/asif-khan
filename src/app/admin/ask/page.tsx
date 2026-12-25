import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { DeleteChat, DeskVisibility, LaunchTests, ModelChoice, NameAndGreeting, RequestActions } from "@/components/admin/DeskManager"
import { previewKey } from "@/lib/admin/preview-key"
import { isSignedIn } from "@/lib/admin/session"
import { findChats, readRequests, readTally, spentThisMonth, type SavedChat, type SavedRequest } from "@/lib/ask/db"
import { askModel, hasApiKey } from "@/lib/ask/engine"
import { readReport, testsRunning } from "@/lib/ask/launch-run"
import { LAUNCH_TESTS } from "@/lib/ask/launch-tests"
import { monthlyCap } from "@/lib/ask/limits"
import { canEmail } from "@/lib/ask/notify"
import { ASK_PATH, ASK_TITLE, REQUESTS, STAMPS } from "@/lib/ask/model"
import { readSettings } from "@/lib/ask/settings"
import { askDir, readWritten } from "@/lib/ask/store"

import { filterFrom } from "./filter"

export const metadata: Metadata = { title: ASK_TITLE }

const SHOWN = 100

export default function DeskPage({ searchParams }: PageProps<"/admin/ask">) {
  return (
    <Suspense fallback={<p className="admin-muted">Loading…</p>}>
      <DeskAdmin searchParams={searchParams} />
    </Suspense>
  )
}

const usd = (n: number) => `$${n.toFixed(2)}`
const when = (t: number) => new Date(t).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Chicago" })

async function DeskAdmin({ searchParams }: Pick<PageProps<"/admin/ask">, "searchParams">) {
  await connection()
  if (!(await isSignedIn())) return <LoginForm next="ask" />
  const head = (
    <>
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link>
      </p>
      <h1 className="admin-h1">{ASK_TITLE}</h1>
    </>
  )
  if (!askDir())
    return (
      <>
        {head}
        <p className="admin-note is-warn">Storage is not set up on this server. deploy/deploy.sh sets ASK_DIR on the next deploy.</p>
      </>
    )

  const written = await readWritten()
  const approved = written.filter((e) => e.state === "approved").length
  const filter = filterFrom(await searchParams)
  const chats = findChats(filter, SHOWN)
  const tally = readTally()
  const settings = await readSettings()
  const requests = readRequests()
  const waiting = requests.filter((r) => !r.done).length
  const report = await readReport()
  const query = new URLSearchParams(Object.entries({ text: filter.text ?? "", stamp: filter.stamp ?? "" }).filter(([, v]) => v))
  const filtered = query.size > 0

  return (
    <>
      {head}
      <ul className="admin-files">
        <li>
          <Link href="/admin/ask/library" className="admin-file">
            <span className="admin-file-t">Library</span>
            <span className="admin-file-d">
              {approved} approved, {written.length - approved} waiting for you
            </span>
          </Link>
        </li>
        <li>
          {/* A plain link: the key in it is made for this page view. */}
          <a href={`${ASK_PATH}?preview=${previewKey("ask")}`} className="admin-file">
            <span className="admin-file-t">Preview the page</span>
            <span className="admin-file-d">Works for an hour, whoever can see the page. Your questions here use the monthly money.</span>
          </a>
        </li>
      </ul>

      <section className="admin-card">
        <h2 className="admin-h2">Requests{waiting ? ` (${waiting} new)` : ""}</h2>
        <p className="admin-muted">
          {canEmail() ? "Each new request is also emailed to you; reply to that email." : "Email alerts are off, so look here for new ones. Reply from your own mailbox."} Then mark
          the request as done. Each one is deleted after six months.
        </p>
        {requests.length ? (
          <ul className="lib-auto">
            {requests.map((r) => (
              <RequestItem key={r.id} request={r} />
            ))}
          </ul>
        ) : (
          <p className="admin-muted lib-below">No requests yet.</p>
        )}
      </section>

      <DeskVisibility visibility={settings.visibility} name={settings.name} hasKey={hasApiKey()} />

      <ModelChoice model={askModel(settings.model)} />

      <NameAndGreeting name={settings.name} greeting={settings.greeting} />

      <section className="admin-card">
        <h2 className="admin-h2">This month</h2>
        <dl className="stats-tiles">
          <div>
            <dt>Spent of {usd(monthlyCap())}</dt>
            <dd>{usd(spentThisMonth())}</dd>
          </div>
          <div>
            <dt>Asked, all time</dt>
            <dd>{tally.asked}</dd>
          </div>
          <div>
            <dt>From the record</dt>
            <dd>{tally.answered}</dd>
          </div>
          <div>
            <dt>Not on record</dt>
            <dd>{tally.none}</dd>
          </div>
        </dl>
        <p className="admin-muted lib-below">
          When the money is used up, only ready answers and the request form work until the next month begins. Your previews and tests count toward the money, but not toward the
          questions.
        </p>
      </section>

      <LaunchTests
        count={LAUNCH_TESTS.length}
        running={testsRunning()}
        report={
          report && {
            when: when(Date.parse(report.started)),
            done: report.results.length,
            total: report.total,
            finished: report.finished !== null,
            clear: report.results.filter((r) => r.verdict === "clear").length,
            usd: usd(report.results.reduce((n, r) => n + r.usd, 0)),
            look: report.results.filter((r) => r.verdict !== "clear").map((r) => ({ id: `${r.test}.${r.run}`, question: r.question, why: r.why.join("; "), answer: r.answer })),
          }
        }
      />

      <section className="admin-card">
        <h2 className="admin-h2">Chats</h2>
        <form className="admin-fields" action="/admin/ask">
          <label className="admin-field">
            <span className="admin-label">Words in a question or answer</span>
            <input name="text" className="admin-input" maxLength={200} defaultValue={filter.text} />
          </label>
          <label className="admin-field">
            <span className="admin-label">Stamp</span>
            <select name="stamp" className="admin-input" defaultValue={filter.stamp ?? ""}>
              <option value="">Any</option>
              {Object.entries(STAMPS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="admin-row lib-actions">
            <button type="submit" className="btn btn-line">
              Show
            </button>
            {filtered ? <Link href="/admin/ask">Clear</Link> : null}
            <a href={`/admin/ask/export?${query}`}>Download {filtered ? "these" : "all"} as JSON</a>
          </div>
        </form>
        {chats.length ? (
          <ul className="lib-auto">
            {chats.map((c) => (
              <ChatItem key={c.id} chat={c} />
            ))}
          </ul>
        ) : (
          <p className="admin-muted lib-below">{filtered ? "No chat matches." : "No chats yet."}</p>
        )}
        {chats.length === SHOWN ? <p className="admin-muted">Only the newest {SHOWN} are shown. The download has all of them.</p> : null}
      </section>
    </>
  )
}

function RequestItem({ request: r }: { request: SavedRequest }) {
  const reply = `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(r.subject ? `Re: ${r.subject}` : "Your question on asifkhan.net")}`
  return (
    <li>
      <p className="admin-muted">
        {r.done ? "Done" : <strong>New</strong>}, {when(r.at)}
      </p>
      <h3 className="lib-auto-t">
        {REQUESTS[r.kind]}
        {r.subject ? `: ${r.subject}` : ""}
      </h3>
      <p className="lib-answer">
        {r.name || "No name given"}, {!r.email ? "no contact details" : r.email.includes("@") ? <a href={reply}>{r.email}</a> : r.email}
      </p>
      {r.times ? <p className="lib-answer">Times: {r.times}</p> : null}
      {r.details ? <p className="lib-answer">{r.details}</p> : null}
      <RequestActions id={r.id} done={r.done} />
    </li>
  )
}

function ChatItem({ chat }: { chat: SavedChat }) {
  return (
    <li>
      <p className="admin-muted">
        {when(chat.started)}
        {chat.preview ? ", your preview" : ""}
        {chat.page ? `, from ${chat.page}` : ""}
      </p>
      {chat.turns.map((t) => (
        <div key={t.id} className="lib-turn">
          <h3 className="lib-auto-t">{t.question}</h3>
          <p className="admin-help">
            {t.answered ? t.stamps.map((s) => STAMPS[s]).join(", ") || "No stamp" : "Could not answer"}
          </p>
          <p className="lib-answer">{t.answer}</p>
          {t.sources.length ? <p className="admin-help">Sources: {t.sources.join("; ")}</p> : null}
        </div>
      ))}
      <DeleteChat id={chat.id} />
    </li>
  )
}
